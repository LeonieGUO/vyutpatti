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

export function getFlagrainCursiveModelDir(): string {
  return path.join(getFlagrainHome(), 'cursive-model');
}

function findCursiveRunnerScript(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'server', 'philology', 'src', 'flagrain_cursive_ocr.py'),
    path.resolve(process.cwd(), 'philology', 'src', 'flagrain_cursive_ocr.py'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'philology', 'src', 'flagrain_cursive_ocr.py'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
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

export type FlagrainCursiveMode = 'auto' | 'cursive' | 'off';

export interface CursiveOcrModelStatus {
  installed: boolean;
  version: string;
  baseModel: string;
  trainedAt?: string;
  uniqueCharacters: number;
  totalGlyphExamples: number;
  referencePlates?: Record<string, number>;
  loocvTop1?: number;
  loocvTop5?: number;
  loocvTop24?: number;
  baselineTop1?: number;
  baselineTop5?: number;
  printedHoldoutTop1?: number;
  sources?: string[];
  attribution?: string;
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
  cursiveModel?: CursiveOcrModelStatus;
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
    .toSorted(compareVersionsDesc);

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
    .toSorted(compareVersionsDesc);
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

export function readCursiveModelStatus(cursiveDir = getFlagrainCursiveModelDir()): CursiveOcrModelStatus | undefined {
  try {
    const metaPath = path.join(cursiveDir, 'model_meta.json');
    const adapterPath = path.join(cursiveDir, 'cursive_adapter.npz');
    const embedPath = path.join(cursiveDir, 'glyph_embed.onnx');
    if (!fs.existsSync(metaPath) || !fs.existsSync(adapterPath) || !fs.existsSync(embedPath)) {
      return undefined;
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as {
      version?: string;
      baseModel?: string;
      trainedAt?: string;
      sources?: string[];
      attribution?: string;
      dataset?: {
        uniqueCharacters?: number;
        totalGlyphExamples?: number;
        referencePlates?: Record<string, number>;
      };
      benchmarks?: {
        loocvUnseenRealManuscript?: {
          baselineTop1?: number;
          baselineTop5?: number;
          cursiveTop1?: number;
          cursiveTop5?: number;
          cursiveTop24?: number;
        };
        unseenPrintedHoldout?: {
          cursiveTop1?: number;
        };
      };
    };
    const loo = meta.benchmarks?.loocvUnseenRealManuscript;
    return {
      installed: true,
      version: meta.version || 'mixocr-v4.9-cursive-v1',
      baseModel: meta.baseModel || 'mixocr-v4.9',
      trainedAt: meta.trainedAt,
      uniqueCharacters: meta.dataset?.uniqueCharacters || 0,
      totalGlyphExamples: meta.dataset?.totalGlyphExamples || 0,
      referencePlates: meta.dataset?.referencePlates,
      loocvTop1: loo?.cursiveTop1,
      loocvTop5: loo?.cursiveTop5,
      loocvTop24: loo?.cursiveTop24,
      baselineTop1: loo?.baselineTop1,
      baselineTop5: loo?.baselineTop5,
      printedHoldoutTop1: meta.benchmarks?.unseenPrintedHoldout?.cursiveTop1,
      sources: meta.sources,
      attribution: meta.attribution,
    };
  } catch {
    return undefined;
  }
}

export function readCursiveAtlas(cursiveDir = getFlagrainCursiveModelDir()): Record<string, unknown> | null {
  try {
    const atlasPath = path.join(cursiveDir, 'cursive_atlas.json');
    if (!fs.existsSync(atlasPath)) return null;
    return JSON.parse(fs.readFileSync(atlasPath, 'utf-8')) as Record<string, unknown>;
  } catch {
    return null;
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
  const cursiveModel = readCursiveModelStatus();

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
    cursiveModel,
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
    let remoteSha: string;
    let remoteDate: string;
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
let autoUpdateBootTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Starts non-blocking background auto-update checks for FlagRain/tangut-mixocr
 * on local macOS/desktop installations (skipped on stateless Cloud Run).
 */
export function startFlagrainAutoUpdateScheduler(): void {
  if (process.env.K_SERVICE || autoUpdateTimer) return;
  const repoDir = getFlagrainRepoDir();
  if (!fs.existsSync(path.join(repoDir, '.git'))) return;

  // Initial check 15s after boot (respects 12h throttle)
  autoUpdateBootTimer = setTimeout(() => {
    autoUpdateBootTimer = null;
    void checkAndUpdateFlagrainModel({ autoApply: true, force: false }).catch(() => {});
  }, 15_000);
  autoUpdateBootTimer.unref();

  autoUpdateTimer = setInterval(() => {
    void checkAndUpdateFlagrainModel({ autoApply: true, force: false }).catch(() => {});
  }, AUTO_CHECK_INTERVAL_MS);
  autoUpdateTimer.unref();
}

export function stopFlagrainAutoUpdateScheduler(): void {
  if (autoUpdateBootTimer) {
    clearTimeout(autoUpdateBootTimer);
    autoUpdateBootTimer = null;
  }
  if (autoUpdateTimer) {
    clearInterval(autoUpdateTimer);
    autoUpdateTimer = null;
  }
}

/**
 * Runs local ONNX FlagRain `tangut-mixocr` inference on an image or PDF file,
 * automatically selecting the newest installed `weights/mixocr-*` model bundle
 * and transparently engaging Vyutpatti's zero-forgetting BabelStone Cursive Tangut
 * Adapter (`~/.vyutpatti-flagrain/cursive-model`) when installed.
 */
export async function runLocalFlagrainOcr(params: {
  inputPath: string;
  direction?: 'auto' | 'h' | 'v';
  cursiveMode?: FlagrainCursiveMode;
  timeoutMs?: number;
}): Promise<{ text: string; engine: string; model: string; cursiveActive?: boolean }> {
  const repoDir = getFlagrainRepoDir();
  const pyBin = getFlagrainPythonBin();
  const ocrPy = path.join(repoDir, 'ocr.py');
  if (!fs.existsSync(ocrPy) || !fs.existsSync(pyBin)) {
    throw new Error('Local FlagRain tangut-mixocr is not installed.');
  }

  const { activeModel, activeModelDir } = detectAvailableFlagrainModels(repoDir);
  const cursiveDir = getFlagrainCursiveModelDir();
  const cursiveStatus = readCursiveModelStatus(cursiveDir);
  const cursiveRunner = findCursiveRunnerScript();
  const cursiveMode: FlagrainCursiveMode = params.cursiveMode || 'auto';
  const useCursiveWrapper = Boolean(
    cursiveMode !== 'off' && cursiveStatus?.installed && cursiveRunner && activeModelDir,
  );

  const ext = path.extname(params.inputPath).toLowerCase();
  const isPdf = ext === '.pdf';
  const outJsonl = path.join(os.tmpdir(), `vyutpatti-flagrain-${process.pid}-${Date.now()}.jsonl`);

  const args: string[] = [];
  if (useCursiveWrapper && cursiveRunner && activeModelDir) {
    args.push(
      cursiveRunner,
      '--model-dir',
      activeModelDir,
      '--repo-dir',
      repoDir,
      '--cursive-dir',
      cursiveDir,
      '--cursive-mode',
      cursiveMode,
    );
  } else {
    args.push(ocrPy);
    if (activeModelDir) {
      args.push('--model-dir', activeModelDir);
    }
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
    let cursiveActive = false;
    if (fs.existsSync(outJsonl)) {
      const raw = fs.readFileSync(outJsonl, 'utf-8').trim();
      for (const row of raw.split('\n')) {
        if (!row.trim()) continue;
        try {
          const obj = JSON.parse(row) as {
            text?: string;
            cursiveActive?: boolean;
            lines?: Array<{ text?: string }>;
          };
          if (obj.cursiveActive) cursiveActive = true;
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
    const modelLabel = cursiveActive
      ? `${activeModel || 'mixocr-v4.9'} + ${cursiveStatus?.version || 'cursive'}`
      : activeModel || 'mixocr-latest';
    return {
      text,
      engine: cursiveActive
        ? `FlagRain tangut-mixocr 本地 ONNX（${activeModel || 'mixocr-v4.9'} + BabelStone 草書擴展 · ${cursiveMode === 'cursive' ? '草書寫本模式' : '自動草書增強'}）`
        : `FlagRain tangut-mixocr 本地 ONNX（${activeModel || 'mixocr-latest'} · 自動更新）`,
      model: modelLabel,
      cursiveActive,
    };
  } finally {
    try {
      if (fs.existsSync(outJsonl)) fs.unlinkSync(outJsonl);
    } catch {
      // ignore
    }
  }
}

export interface FlagrainGlyphCandidate {
  char: string;
  codepoint: string;
  prob: number;
  cursiveAtlas?: {
    references: string;
    meaning: string;
    exampleCount: number;
  };
}

export interface FlagrainGlyphOcrResult {
  text: string;
  candidates: FlagrainGlyphCandidate[];
  cursiveActive: boolean;
  cursiveMode: FlagrainCursiveMode;
  cursiveDomainScore?: number | null;
  cursiveVersion?: string | null;
  engine: string;
  model: string;
}

/**
 * Recognizes a single cropped Tangut character (including cursive manuscript glyphs)
 * using the local `mixocr-v4.9` + BabelStone Cursive Residual Adapter, returning top-K
 * ranked Unicode Tangut candidates with cursive reference metadata.
 */
export async function runLocalFlagrainGlyphOcr(params: {
  inputPath: string;
  cursiveMode?: FlagrainCursiveMode;
  topK?: number;
  timeoutMs?: number;
}): Promise<FlagrainGlyphOcrResult> {
  const repoDir = getFlagrainRepoDir();
  const pyBin = getFlagrainPythonBin();
  const { activeModel, activeModelDir } = detectAvailableFlagrainModels(repoDir);
  const cursiveDir = getFlagrainCursiveModelDir();
  const cursiveRunner = findCursiveRunnerScript();
  if (!activeModelDir || !fs.existsSync(pyBin) || !cursiveRunner) {
    throw new Error('Local FlagRain cursive glyph OCR runtime is not installed.');
  }

  const cursiveMode: FlagrainCursiveMode = params.cursiveMode || 'auto';
  const topK = Math.max(1, Math.min(48, Number(params.topK) || 24));
  const outJson = path.join(os.tmpdir(), `vyutpatti-flagrain-glyph-${process.pid}-${Date.now()}.json`);

  const args = [
    cursiveRunner,
    '--model-dir',
    activeModelDir,
    '--repo-dir',
    repoDir,
    '--cursive-dir',
    cursiveDir,
    '--cursive-mode',
    cursiveMode,
    '--glyph',
    '--top-k',
    String(topK),
    '--out',
    outJson,
    params.inputPath,
  ];

  try {
    await execFileAsync(pyBin, args, {
      cwd: repoDir,
      timeout: params.timeoutMs || 60_000,
      maxBuffer: 10 * 1024 * 1024,
    });
    const rows = JSON.parse(fs.readFileSync(outJson, 'utf-8')) as Array<{
      text?: string;
      candidates?: FlagrainGlyphCandidate[];
      cursiveActive?: boolean;
      cursiveMode?: FlagrainCursiveMode;
      cursiveDomainScore?: number | null;
      cursiveVersion?: string | null;
    }>;
    const first = rows[0] || {};
    const active = Boolean(first.cursiveActive);
    return {
      text: first.text || '',
      candidates: first.candidates || [],
      cursiveActive: active,
      cursiveMode,
      cursiveDomainScore: first.cursiveDomainScore ?? null,
      cursiveVersion: first.cursiveVersion ?? null,
      model: active ? `${activeModel} + ${first.cursiveVersion || 'cursive'}` : activeModel,
      engine: active
        ? `FlagRain tangut-mixocr 單字辨識（${activeModel} + BabelStone 草書擴展）`
        : `FlagRain tangut-mixocr 單字辨識（${activeModel}）`,
    };
  } finally {
    try {
      if (fs.existsSync(outJson)) fs.unlinkSync(outJson);
    } catch {
      // ignore
    }
  }
}
