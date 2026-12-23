import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execNeedsShell, findExecutable } from './platformUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

const DEFAULT_REPO_OWNER = 'LeonieGUO';
const DEFAULT_REPO_NAME = 'vyutpatti';
const DEFAULT_REPO_URL = `https://github.com/${DEFAULT_REPO_OWNER}/${DEFAULT_REPO_NAME}`;
const CHECK_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export interface AppUpdateCommit {
  sha: string;
  message: string;
  date?: string;
}

export type AppUpdateStage =
  | 'idle'
  | 'pulling'
  | 'installing'
  | 'building'
  | 'restarting'
  | 'done'
  | 'error';

export interface AppUpdateStatus {
  supported: boolean;
  isGitRepo: boolean;
  canOneClickUpdate: boolean;
  currentVersion: string;
  localSha: string;
  remoteSha: string;
  branch: string;
  behindCount: number;
  hasUpdate: boolean;
  dirtyTrackedFiles: number;
  commits: AppUpdateCommit[];
  repoUrl: string;
  checkedAt: string;
  error?: string;
  updating: boolean;
  updateState: AppUpdateStage;
  updateMessage?: string;
}

export interface ApplyAppUpdateResult {
  ok: boolean;
  status: AppUpdateStatus;
  log: string;
  willRestart: boolean;
  error?: string;
}

function isCloudRunEnv(): boolean {
  return Boolean(process.env.K_SERVICE || process.env.CLOUD_RUN_JOB);
}

function readLocalPackageVersion(rootDir = PROJECT_ROOT): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf-8')) as {
      version?: string;
    };
    return String(pkg.version || '1.0.0');
  } catch {
    return '1.0.0';
  }
}

export function hashFileIfExists(filePath: string): string {
  try {
    if (!fs.existsSync(filePath)) return '';
    return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
  } catch {
    return '';
  }
}

export function shouldInstallDeps(beforeHash: string, afterHash: string): boolean {
  return Boolean(afterHash && beforeHash !== afterHash);
}

export function parseGitLogOutput(raw: string): AppUpdateCommit[] {
  if (!raw || !raw.trim()) return [];
  const commits: AppUpdateCommit[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split('\t');
    const sha = (parts[0] || '').trim();
    const message = (parts[1] || '').trim();
    const date = (parts[2] || '').trim() || undefined;
    if (sha && message) {
      commits.push({ sha, message, date });
    }
  }
  return commits;
}

export function parseGitHubRepoUrl(remoteUrl: string): { owner: string; repo: string; webUrl: string } {
  const raw = (remoteUrl || '').trim();
  const match = raw.match(/github\.com[:/]([^/]+)\/([^/.]+?)(?:\.git)?$/i);
  if (match) {
    const owner = match[1];
    const repo = match[2];
    return { owner, repo, webUrl: `https://github.com/${owner}/${repo}` };
  }
  return { owner: DEFAULT_REPO_OWNER, repo: DEFAULT_REPO_NAME, webUrl: DEFAULT_REPO_URL };
}

function buildExecEnv(): NodeJS.ProcessEnv {
  const extra =
    process.platform === 'win32'
      ? ''
      : '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:';
  return {
    ...process.env,
    PATH: extra + (process.env.PATH || ''),
    GIT_TERMINAL_PROMPT: '0',
  };
}

function runCmd(
  bin: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      {
        cwd,
        timeout: timeoutMs,
        maxBuffer: 10 * 1024 * 1024,
        env: buildExecEnv(),
        shell: execNeedsShell(bin),
      },
      (err, stdout, stderr) => {
        if (err) {
          const detail = (stderr || stdout || err.message || '').trim();
          reject(new Error(detail || `${bin} ${args.join(' ')} failed`));
          return;
        }
        resolve({ stdout: String(stdout || ''), stderr: String(stderr || '') });
      },
    );
  });
}

function resolveGitBin(): string {
  return (
    findExecutable(['git'], ['/opt/homebrew/bin/git', '/usr/local/bin/git', '/usr/bin/git']) || 'git'
  );
}

function resolveNpmBin(): string {
  return (
    findExecutable(['npm'], ['/opt/homebrew/bin/npm', '/usr/local/bin/npm', '/usr/bin/npm']) || 'npm'
  );
}

let cachedStatus: { value: AppUpdateStatus; fetchedAtMs: number } | null = null;
let updateInFlight = false;
let currentUpdateState: AppUpdateStage = 'idle';
let currentUpdateMessage = '';

export function getLiveUpdateState(): {
  updating: boolean;
  updateState: AppUpdateStage;
  updateMessage?: string;
} {
  return {
    updating: updateInFlight,
    updateState: currentUpdateState,
    updateMessage: currentUpdateMessage || undefined,
  };
}

async function fetchGitHubLatestCommit(
  owner: string,
  repo: string,
  branch = 'main',
): Promise<{ sha: string; message: string; date?: string } | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const resp = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(branch)}`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Vyutpatti-Desktop-Updater',
        },
        signal: ctrl.signal,
      },
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      sha?: string;
      commit?: { message?: string; committer?: { date?: string } };
    };
    if (!data?.sha) return null;
    return {
      sha: data.sha.slice(0, 7),
      message: String(data.commit?.message || '').split('\n')[0].trim(),
      date: data.commit?.committer?.date,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAppUpdate(force = false): Promise<AppUpdateStatus> {
  const currentVersion = readLocalPackageVersion();
  const live = getLiveUpdateState();
  const nowIso = new Date().toISOString();

  if (isCloudRunEnv()) {
    return {
      supported: false,
      isGitRepo: false,
      canOneClickUpdate: false,
      currentVersion,
      localSha: '',
      remoteSha: '',
      branch: '',
      behindCount: 0,
      hasUpdate: false,
      dirtyTrackedFiles: 0,
      commits: [],
      repoUrl: DEFAULT_REPO_URL,
      checkedAt: nowIso,
      ...live,
    };
  }

  if (updateInFlight && cachedStatus) {
    return { ...cachedStatus.value, ...live };
  }

  if (!force && cachedStatus && Date.now() - cachedStatus.fetchedAtMs < CHECK_CACHE_TTL_MS) {
    return { ...cachedStatus.value, ...live };
  }

  const isGitRepo = fs.existsSync(path.join(PROJECT_ROOT, '.git'));
  if (!isGitRepo) {
    const remote = await fetchGitHubLatestCommit(DEFAULT_REPO_OWNER, DEFAULT_REPO_NAME, 'main');
    const status: AppUpdateStatus = {
      supported: true,
      isGitRepo: false,
      canOneClickUpdate: false,
      currentVersion,
      localSha: '',
      remoteSha: remote?.sha || '',
      branch: 'main',
      behindCount: 0,
      hasUpdate: false,
      dirtyTrackedFiles: 0,
      commits: remote ? [{ sha: remote.sha, message: remote.message, date: remote.date }] : [],
      repoUrl: DEFAULT_REPO_URL,
      checkedAt: nowIso,
      ...live,
    };
    cachedStatus = { value: status, fetchedAtMs: Date.now() };
    return status;
  }

  const gitBin = resolveGitBin();
  let branch = 'main';
  let localSha = '';
  let remoteSha = '';
  let behindCount = 0;
  let dirtyTrackedFiles = 0;
  let commits: AppUpdateCommit[] = [];
  let repoInfo = { owner: DEFAULT_REPO_OWNER, repo: DEFAULT_REPO_NAME, webUrl: DEFAULT_REPO_URL };
  let errMsg: string | undefined;

  try {
    const [brRes, headRes, remoteRes, statusRes] = await Promise.all([
      runCmd(gitBin, ['rev-parse', '--abbrev-ref', 'HEAD'], PROJECT_ROOT, 5000),
      runCmd(gitBin, ['rev-parse', '--short', 'HEAD'], PROJECT_ROOT, 5000),
      runCmd(gitBin, ['remote', 'get-url', 'origin'], PROJECT_ROOT, 5000).catch(() => ({
        stdout: '',
        stderr: '',
      })),
      runCmd(gitBin, ['status', '--porcelain', '--untracked-files=no'], PROJECT_ROOT, 5000).catch(
        () => ({ stdout: '', stderr: '' }),
      ),
    ]);
    branch = brRes.stdout.trim() || 'main';
    localSha = headRes.stdout.trim();
    repoInfo = parseGitHubRepoUrl(remoteRes.stdout);
    dirtyTrackedFiles = statusRes.stdout
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean).length;

    const targetBranch = branch === 'master' ? 'master' : 'main';
    let fetchOk = false;
    try {
      await runCmd(gitBin, ['fetch', 'origin', targetBranch, '--quiet'], PROJECT_ROOT, 15000);
      fetchOk = true;
    } catch (fetchErr) {
      errMsg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
    }

    if (fetchOk) {
      const ref = `origin/${targetBranch}`;
      const [remShaRes, countRes, logRes] = await Promise.all([
        runCmd(gitBin, ['rev-parse', '--short', ref], PROJECT_ROOT, 5000),
        runCmd(gitBin, ['rev-list', '--count', `HEAD..${ref}`], PROJECT_ROOT, 5000),
        runCmd(
          gitBin,
          ['log', '--format=%h\t%s\t%cI', '-n', '8', `HEAD..${ref}`],
          PROJECT_ROOT,
          5000,
        ),
      ]);
      remoteSha = remShaRes.stdout.trim();
      behindCount = Math.max(0, Number.parseInt(countRes.stdout.trim(), 10) || 0);
      commits = parseGitLogOutput(logRes.stdout);
      errMsg = undefined;
    } else {
      // Fallback to GitHub public REST API if git fetch failed (e.g. SSH key/proxy issue)
      const ghLatest = await fetchGitHubLatestCommit(repoInfo.owner, repoInfo.repo, targetBranch);
      if (ghLatest) {
        remoteSha = ghLatest.sha;
        if (localSha && remoteSha && !remoteSha.startsWith(localSha) && !localSha.startsWith(remoteSha)) {
          behindCount = 1;
          commits = [{ sha: ghLatest.sha, message: ghLatest.message, date: ghLatest.date }];
        }
        errMsg = undefined;
      }
    }
  } catch (err) {
    errMsg = err instanceof Error ? err.message : '無法檢查 GitHub 更新。';
  }

  const canOneClickUpdate = isGitRepo && (branch === 'main' || branch === 'master');
  const status: AppUpdateStatus = {
    supported: true,
    isGitRepo,
    canOneClickUpdate,
    currentVersion,
    localSha,
    remoteSha: remoteSha || localSha,
    branch,
    behindCount,
    hasUpdate: behindCount > 0,
    dirtyTrackedFiles,
    commits,
    repoUrl: repoInfo.webUrl,
    checkedAt: nowIso,
    error: errMsg,
    ...live,
  };
  cachedStatus = { value: status, fetchedAtMs: Date.now() };
  return status;
}

function scheduleSelfRestart(): void {
  const port = process.env.PORT || '3188';

  // On macOS with LaunchAgent installed (`com.vyutpatti.reader`), ask launchd to cleanly kickstart us
  if (process.platform === 'darwin') {
    const plistPath = path.join(os.homedir(), 'Library', 'LaunchAgents', 'com.vyutpatti.reader.plist');
    if (fs.existsSync(plistPath)) {
      const uid = typeof process.getuid === 'function' ? process.getuid() : 501;
      setTimeout(() => {
        try {
          const child = spawn(
            '/bin/launchctl',
            ['kickstart', '-k', `gui/${uid}/com.vyutpatti.reader`],
            { detached: true, stdio: 'ignore' },
          );
          child.unref();
        } catch {
          process.exit(0);
        }
      }, 700);
      return;
    }
  }

  // Generic cross-platform restart (start_vyutpatti.py / npm start / Windows / Linux):
  // Spawn a tiny detached helper that waits briefly for this process to exit & release PORT,
  // then launches the freshly compiled `server/dist/index.js`.
  const serverEntry = path.join(PROJECT_ROOT, 'server', 'dist', 'index.js');
  const nodeBin = process.execPath;
  setTimeout(() => {
    try {
      const respawnScript = [
        'const { spawn } = require("node:child_process");',
        'setTimeout(() => {',
        '  const child = spawn(process.argv[1], [process.argv[2]], {',
        '    cwd: process.argv[3],',
        '    env: { ...process.env, PORT: process.argv[4] },',
        '    detached: true,',
        '    stdio: "ignore",',
        '  });',
        '  child.unref();',
        '}, 900);',
      ].join(' ');
      const helper = spawn(
        nodeBin,
        ['-e', respawnScript, nodeBin, serverEntry, PROJECT_ROOT, String(port)],
        {
          cwd: PROJECT_ROOT,
          detached: true,
          stdio: 'ignore',
          env: buildExecEnv(),
        },
      );
      helper.unref();
    } catch {
      // fall through
    }
    process.exit(0);
  }, 600);
}

export async function applyAppUpdate(): Promise<ApplyAppUpdateResult> {
  if (isCloudRunEnv()) {
    const st = await checkAppUpdate(false);
    return {
      ok: false,
      status: st,
      log: '',
      willRestart: false,
      error: '雲端容器模式不支援線上自更新。',
    };
  }

  if (updateInFlight) {
    const st = await checkAppUpdate(false);
    return {
      ok: false,
      status: st,
      log: '',
      willRestart: false,
      error: '已有更新程序正在執行中，請稍候…',
    };
  }

  const preStatus = await checkAppUpdate(true);
  if (!preStatus.isGitRepo || !preStatus.canOneClickUpdate) {
    return {
      ok: false,
      status: preStatus,
      log: '',
      willRestart: false,
      error: preStatus.isGitRepo
        ? `目前位於非主分支（${preStatus.branch}），請先切回 main 分支或手動 git pull。`
        : '目前安裝目錄非 Git 倉庫，請前往 GitHub 下載最新版本。',
    };
  }

  updateInFlight = true;
  const logs: string[] = [];
  const gitBin = resolveGitBin();
  const npmBin = resolveNpmBin();
  const targetBranch = preStatus.branch === 'master' ? 'master' : 'main';

  const serverLockPath = path.join(PROJECT_ROOT, 'server', 'package-lock.json');
  const clientLockPath = path.join(PROJECT_ROOT, 'client', 'package-lock.json');
  const serverLockBefore = hashFileIfExists(serverLockPath);
  const clientLockBefore = hashFileIfExists(clientLockPath);

  try {
    // 1. Pull latest commits from GitHub
    currentUpdateState = 'pulling';
    currentUpdateMessage = '正在從 GitHub 拉取最新程式碼…';
    await runCmd(gitBin, ['fetch', 'origin', targetBranch], PROJECT_ROOT, 30_000);
    const pullArgs =
      preStatus.dirtyTrackedFiles > 0
        ? ['pull', '--rebase', '--autostash', 'origin', targetBranch]
        : ['pull', '--ff-only', 'origin', targetBranch];
    const pullRes = await runCmd(gitBin, pullArgs, PROJECT_ROOT, 60_000);
    logs.push(`[git pull]\n${(pullRes.stdout || pullRes.stderr).trim()}`);

    // 2. Reinstall npm dependencies ONLY when package-lock.json actually changed
    const needServerInstall = shouldInstallDeps(serverLockBefore, hashFileIfExists(serverLockPath));
    const needClientInstall = shouldInstallDeps(clientLockBefore, hashFileIfExists(clientLockPath));
    if (needServerInstall || needClientInstall) {
      currentUpdateState = 'installing';
      currentUpdateMessage = '偵測到套件依賴更新，正在安裝 npm 套件…';
      if (needServerInstall) {
        const res = await runCmd(
          npmBin,
          ['--prefix', 'server', 'install', '--no-audit', '--no-fund'],
          PROJECT_ROOT,
          180_000,
        );
        logs.push(`[npm server install]\n${(res.stdout || res.stderr).trim().slice(-500)}`);
      }
      if (needClientInstall) {
        const res = await runCmd(
          npmBin,
          ['--prefix', 'client', 'install', '--no-audit', '--no-fund'],
          PROJECT_ROOT,
          180_000,
        );
        logs.push(`[npm client install]\n${(res.stdout || res.stderr).trim().slice(-500)}`);
      }
    }

    // 3. Rebuild frontend & backend
    currentUpdateState = 'building';
    currentUpdateMessage = '正在編譯新版前端介面與後端服務…';
    const buildClient = await runCmd(
      npmBin,
      ['--prefix', 'client', 'run', 'build'],
      PROJECT_ROOT,
      180_000,
    );
    logs.push(`[client build]\n${(buildClient.stdout || buildClient.stderr).trim().slice(-400)}`);

    const buildServer = await runCmd(
      npmBin,
      ['--prefix', 'server', 'run', 'build'],
      PROJECT_ROOT,
      120_000,
    );
    logs.push(`[server build]\n${(buildServer.stdout || buildServer.stderr).trim().slice(-400)}`);

    // 4. Refresh status & trigger graceful restart
    currentUpdateState = 'restarting';
    currentUpdateMessage = '更新完成，正在自動重啟 Vyutpatti 本機服務…';
    cachedStatus = null;
    updateInFlight = false;
    const afterStatus = await checkAppUpdate(true);
    afterStatus.updateState = 'restarting';
    afterStatus.updateMessage = currentUpdateMessage;

    scheduleSelfRestart();

    return {
      ok: true,
      status: afterStatus,
      log: logs.join('\n\n'),
      willRestart: true,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : '更新失敗，請稍後再試。';
    currentUpdateState = 'error';
    currentUpdateMessage = message;
    updateInFlight = false;
    const failStatus = await checkAppUpdate(false);
    return {
      ok: false,
      status: { ...failStatus, updateState: 'error', updateMessage: message },
      log: logs.join('\n\n'),
      willRestart: false,
      error: message,
    };
  }
}
