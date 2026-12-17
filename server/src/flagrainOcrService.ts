import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { getVenvPythonCandidates } from './platformUtils.js';

const execFileAsync = promisify(execFile);

const FLAGRAIN_GITHUB_REPO = 'FlagRain/tangut-mixocr';
const FLAGRAIN_GIT_URL = `https://github.com/${FLAGRAIN_GITHUB_REPO}.git`;
const FLAGRAIN_COMMITS_API = `https://api.github.com/repos/${FLAGRAIN_GITHUB_REPO}/commits/main`;
const AUTO_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000; // Check every 12 hours

export function getFlagrainHome(): string {
  return process.env.VYUTPATTI_FLAGRAIN_HOME || path.join(os.homedir(), '.vyutpatti-flagrain');
}

export function getFlagrainRepoDir(): string {
  return path.join(getFlagrainHome(), 'tangut-mixocr');
}

export function getFlagrainPythonBin(platform: NodeJS.Platform = process.platform): string {
  const venvDir = path.join(getFlagrainHome(), '.venv');
  const candidates = getVenvPythonCandidates(venvDir, platform);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

function getFlagrainStatePath(): string {
  return path.join(getFlagrainHome(), 'state.json');
}

export interface FlagrainModelStatus {
  installed: boolean;
  repoDir: string;
  pythonAvailable: boolean;
  activeModel: string;
  availableModels: string[];
  localCommit: string;
  localCommitDate: string;
  localCommitMessage: string;
  remoteCommit?: string;
  remoteCommitDate?: string;
  updateAvailable: boolean;
  lastCheckedAt?: string;
  lastUpdatedAt?: string;
  autoUpdateEnabled: boolean;
  fallbackWebUrl: string;
  lastError?: string;
}

interface FlagrainPersistedState {
  remoteCommit?: string;
  remoteCommitDate?: string;
  lastCheckedAt?: string;
  lastUpdatedAt?: string;
  lastError?: string;
}

function readPersistedState(): FlagrainPersistedState {
  try {
    const p = getFlagrainStatePath();
    if (!fs.existsSync(p)) return {};
    return JSON.parse(fs.readFileSync(p, 'utf-8')) as FlagrainPersistedState;
  } catch {
    return {};
  }
}

function writePersistedState(patch: Partial<FlagrainPersistedState>): void {
  try {
    const home = getFlagrainHome();
    fs.mkdirSync(home, { recursive: true });
    const prev = readPersistedState();
    const next = { ...prev, ...patch };
    fs.writeFileSync(getFlagrainStatePath(), JSON.stringify(next, null, 2), 'utf-8');
  } catch {
    // ignore
  }
}

function parseVersionTuple(name: string): number[] {
  const m = name.match(/v(\d+(?:\.\d+)*)/i);
  if (!m) return [0];
  return m[1].split('.').map((n) => Number(n) || 0);
}

function compareVersionsDesc(a: string, b: string): number {
  const va = parseVersionTuple(a);
  const vb = parseVersionTuple(b);
  const len = Math.max(va.length, vb.length);
  for (let i = 0; i < len; i += 1) {
    const da = va[i] || 0;
    const db = vb[i] || 0;
    if (da !== db) return db - da;
  }
  return b.localeCompare(a);
}

/**
 * Dynamically discovers the newest `weights/mixocr-*` model bundle directory
 * so FlagRain upgrades (e.g., mixocr-v4.9 -> mixocr-v4.10 -> mixocr-v5.0)
 * take effect automatically without changing code.
 */
export function detectAvailableFlagrainModels(repoDir = getFlagrainRepoDir()): {
  activeModel: string;
  activeModelDir: string | null;
  availableModels: string[];
} {
  const weightsDir = path.join(repoDir, 'weights');
  if (!fs.existsSync(weightsDir)) {
    return { activeModel: '', activeModelDir: null, availableModels: [] };
  }
  const entries = fs.readdirSync(weightsDir, { withFileTypes: true });
  const modelDirs = entries
    .filter((d) => d.isDirectory() && /^mixocr-v/i.test(d.name))
    .map((d) => d.name)
    .filter((name) => {
      const dir = path.join(weightsDir, name);
      return fs.existsSync(path.join(dir, 'model_info.json')) || fs.existsSync(path.join(dir, 'rec.onnx'));
    })
    .sort(compareVersionsDesc);

  if (modelDirs.length > 0) {
    return {
      activeModel: modelDirs[0],
      activeModelDir: path.join(weightsDir, modelDirs[0]),
      availableModels: modelDirs,
    };
  }

  // Fallback to legacy top-level onnx weights (mixocr-v4.onnx / mixocr-v3.onnx)
  const onnxFiles = entries
    .filter((d) => d.isFile() && /^mixocr-v\d+(?:\.\d+)?\.onnx$/i.test(d.name))
    .map((d) => d.name.replace(/\.onnx$/i, ''))
    .sort(compareVersionsDesc);
  return {
    activeModel: onnxFiles[0] || '',
    activeModelDir: null,
    availableModels: onnxFiles,
  };
}

async function readLocalGitInfo(repoDir: string): Promise<{ sha: string; date: string; message: string }> {
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', repoDir, 'log', '-1', '--format=%H%n%cI%n%s'],
      { timeout: 10_000 },
    );
    const lines = stdout.trim().split('\n');
    return {
      sha: (lines[0] || '').trim(),
      date: (lines[1] || '').trim(),
      message: (lines[2] || '').trim(),
    };
  } catch {
    return { sha: '', date: '', message: '' };
  }
}

export async function getFlagrainStatus(): Promise<FlagrainModelStatus> {
  const repoDir = getFlagrainRepoDir();
  const pyBin = getFlagrainPythonBin();
  const installed = fs.existsSync(path.join(repoDir, 'ocr.py'));
  const pythonAvailable = fs.existsSync(pyBin);
  const { activeModel, availableModels } = detectAvailableFlagrainModels(repoDir);
  const gitInfo = installed ? await readLocalGitInfo(repoDir) : { sha: '', date: '', message: '' };
  const state = readPersistedState();

  const updateAvailable = Boolean(
    installed && state.remoteCommit && gitInfo.sha && state.remoteCommit !== gitInfo.sha,
  );

  return {
    installed,
    repoDir,
    pythonAvailable,
    activeModel,
    availableModels,
    localCommit: gitInfo.sha.slice(0, 8),
    localCommitDate: gitInfo.date,
    localCommitMessage: gitInfo.message,
    remoteCommit: state.remoteCommit?.slice(0, 8),
    remoteCommitDate: state.remoteCommitDate,
    updateAvailable,
    lastCheckedAt: state.lastCheckedAt,
    lastUpdatedAt: state.lastUpdatedAt,
    autoUpdateEnabled: true,
    fallbackWebUrl: 'https://ocr.flagrain.cn',
    lastError: state.lastError,
  };
}

let updateInFlight: Promise<{ updated: boolean; status: FlagrainModelStatus }> | null = null;

/**
 * Checks FlagRain/tangut-mixocr upstream main branch on GitHub.
 * If a newer commit / model release exists (and autoApply is true), automatically pulls
 * the latest code + ONNX weights cleanly via shallow fetch + reset.
 */
export async function checkAndUpdateFlagrainModel(options?: {
  autoApply?: boolean;
  force?: boolean;
}): Promise<{ updated: boolean; status: FlagrainModelStatus }> {
  if (updateInFlight) return updateInFlight;

  updateInFlight = (async () => {
    const autoApply = options?.autoApply !== false;
    const force = options?.force === true;
    const repoDir = getFlagrainRepoDir();
    const state = readPersistedState();

    if (!force && state.lastCheckedAt) {
      const elapsed = Date.now() - Date.parse(state.lastCheckedAt);
      if (Number.isFinite(elapsed) && elapsed < AUTO_CHECK_INTERVAL_MS) {
        return { updated: false, status: await getFlagrainStatus() };
      }
    }

    const nowIso = new Date().toISOString();
    let remoteSha = '';
    let remoteDate = '';
    try {
      const resp = await fetch(FLAGRAIN_COMMITS_API, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Vyutpatti-Philology-Reader',
        },
        signal: AbortSignal.timeout(15_000),
      });
      if (!resp.ok) {
        throw new Error(`GitHub API HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        sha?: string;
        commit?: { committer?: { date?: string } };
      };
      remoteSha = String(data.sha || '').trim();
      remoteDate = String(data.commit?.committer?.date || '').trim();
      writePersistedState({
        remoteCommit: remoteSha || state.remoteCommit,
        remoteCommitDate: remoteDate || state.remoteCommitDate,
        lastCheckedAt: nowIso,
        lastError: undefined,
      });
    } catch (err) {
      writePersistedState({
        lastCheckedAt: nowIso,
        lastError: err instanceof Error ? err.message : String(err),
      });
      return { updated: false, status: await getFlagrainStatus() };
    }

    const installed = fs.existsSync(path.join(repoDir, '.git'));
    if (!installed) {
      if (!autoApply) {
        return { updated: false, status: await getFlagrainStatus() };
      }
      // Do not auto-clone on Cloud Run (ephemeral stateless container uses web fallback)
      if (process.env.K_SERVICE) {
        return { updated: false, status: await getFlagrainStatus() };
      }
      fs.mkdirSync(getFlagrainHome(), { recursive: true });
      await execFileAsync('git', ['clone', '--depth', '1', FLAGRAIN_GIT_URL, repoDir], {
        timeout: 300_000,
      });
      writePersistedState({ lastUpdatedAt: nowIso, lastError: undefined });
      return { updated: true, status: await getFlagrainStatus() };
    }

    const local = await readLocalGitInfo(repoDir);
    if (autoApply && remoteSha && local.sha && remoteSha !== local.sha) {
      try {
        await execFileAsync('git', ['-C', repoDir, 'fetch', '--depth', '1', 'origin', 'main'], {
          timeout: 180_000,
        });
        await execFileAsync('git', ['-C', repoDir, 'reset', '--hard', 'origin/main'], {
          timeout: 30_000,
        });
        writePersistedState({
          lastUpdatedAt: new Date().toISOString(),
          lastError: undefined,
        });
        const newStatus = await getFlagrainStatus();
        console.log(
          `[FlagRain] Auto-updated tangut-mixocr to ${newStatus.localCommit} (active model: ${newStatus.activeModel})`,
        );
        return { updated: true, status: newStatus };
      } catch (err) {
        writePersistedState({
          lastError: err instanceof Error ? err.message : String(err),
        });
        return { updated: false, status: await getFlagrainStatus() };
      }
    }

    return { updated: false, status: await getFlagrainStatus() };
  })();

  try {
    return await updateInFlight;
  } finally {
    updateInFlight = null;
  }
}

let autoUpdateTimer: ReturnType<typeof setInterval> | null = null;

/**
 * Starts non-blocking background auto-update checks for FlagRain/tangut-mixocr
 * on local macOS/desktop installations (skipped on stateless Cloud Run).
 */
export function startFlagrainAutoUpdateScheduler(): void {
  if (process.env.K_SERVICE || autoUpdateTimer) return;
  const repoDir = getFlagrainRepoDir();
  if (!fs.existsSync(path.join(repoDir, '.git'))) return;

  // Initial check 15s after boot (respects 12h throttle)
  setTimeout(() => {
    void checkAndUpdateFlagrainModel({ autoApply: true, force: false }).catch(() => {});
  }, 15_000).unref();

  autoUpdateTimer = setInterval(() => {
    void checkAndUpdateFlagrainModel({ autoApply: true, force: false }).catch(() => {});
  }, AUTO_CHECK_INTERVAL_MS);
  autoUpdateTimer.unref();
}

/**
 * Runs local ONNX FlagRain `tangut-mixocr` inference on an image or PDF file,
 * automatically selecting the newest installed `weights/mixocr-*` model bundle.
 */
export async function runLocalFlagrainOcr(params: {
  inputPath: string;
  direction?: 'auto' | 'h' | 'v';
  timeoutMs?: number;
}): Promise<{ text: string; engine: string; model: string }> {
  const repoDir = getFlagrainRepoDir();
  const pyBin = getFlagrainPythonBin();
  const ocrPy = path.join(repoDir, 'ocr.py');
  if (!fs.existsSync(ocrPy) || !fs.existsSync(pyBin)) {
    throw new Error('Local FlagRain tangut-mixocr is not installed.');
  }

  const { activeModel, activeModelDir } = detectAvailableFlagrainModels(repoDir);
  const ext = path.extname(params.inputPath).toLowerCase();
  const isPdf = ext === '.pdf';
  const outJsonl = path.join(os.tmpdir(), `vyutpatti-flagrain-${process.pid}-${Date.now()}.jsonl`);

  const args = [ocrPy];
  if (activeModelDir) {
    args.push('--model-dir', activeModelDir);
  }
  if (params.direction) {
    args.push('--direction', params.direction);
  }
  if (isPdf) {
    args.push('--pdf', params.inputPath, '--out', outJsonl);
  } else {
    args.push('--page', params.inputPath, '--out', outJsonl);
  }

  try {
    const { stdout } = await execFileAsync(pyBin, args, {
      cwd: repoDir,
      timeout: params.timeoutMs || 240_000,
      maxBuffer: 20 * 1024 * 1024,
    });

    const lines: string[] = [];
    if (fs.existsSync(outJsonl)) {
      const raw = fs.readFileSync(outJsonl, 'utf-8').trim();
      for (const row of raw.split('\n')) {
        if (!row.trim()) continue;
        try {
          const obj = JSON.parse(row) as { text?: string; lines?: Array<{ text?: string }> };
          if (typeof obj.text === 'string' && obj.text.trim()) {
            lines.push(obj.text.trim());
          } else if (Array.isArray(obj.lines)) {
            for (const ln of obj.lines) {
              if (ln?.text && ln.text.trim()) lines.push(ln.text.trim());
            }
          }
        } catch {
          // ignore
        }
      }
    }

    const text = lines.length > 0 ? lines.join('\n') : stdout.trim();
    const modelLabel = activeModel || 'mixocr-latest';
    return {
      text,
      engine: `FlagRain tangut-mixocr 本地 ONNX（${modelLabel} · 自動更新）`,
      model: modelLabel,
    };
  } finally {
    try {
      if (fs.existsSync(outJsonl)) fs.unlinkSync(outJsonl);
    } catch {
      // ignore
    }
  }
}
