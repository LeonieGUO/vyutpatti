import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { parseBilingualMarkdown, parseGeminiPairOutput } from './bilingualParser.js';
import { getBridgeTask, upsertBridgeTask } from './bridgeService.js';
import { preprocessWithVakbod } from './glossService.js';
import {
  getDocument,
  getLiteratureReviews,
  getSettings,
  resolveApiKey,
  saveDocument,
  saveLiteratureReviews,
  saveSettings,
} from './storage.js';
import { getStyleGuidePromptBlock } from './styleGuideService.js';
import { execNeedsShell, findExecutable } from './platformUtils.js';
import { shellQuote, validateAccountEmail, validateGcpProjectId } from './security.js';
import { sanitizeThinkingLevelForModel } from './thinkingRouter.js';
import type {
  BridgeTaskRecord,
  DocumentRecord,
  GeminiAccountEngine,
  GeminiAccountStatus,
  LiteratureReviewRecord,
  ParagraphItem,
} from './types.js';
import { recordUsage } from './usageService.js';

let cachedGcloudAccount: { email: string; checkedAt: number } | null = null;
let cachedAgyUsage: { loggedIn: boolean; quotaSummary?: string; checkedAt: number } | null = null;

function findGeminiCliPath(): string | undefined {
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  return findExecutable(['gemini'], [
    '/opt/homebrew/bin/gemini',
    '/usr/local/bin/gemini',
    path.join(home, '.npm-global', 'bin', 'gemini'),
    path.join(home, '.local', 'bin', 'gemini'),
    path.join(appData, 'npm', 'gemini.cmd'),
  ]);
}

function findAgyCliPath(): string | undefined {
  const home = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  return findExecutable(['agy'], [
    path.join(home, '.gemini', 'bin', 'agy'),
    path.join(home, '.gemini', 'bin', 'agy.exe'),
    path.join(localAppData, 'Programs', 'Antigravity', 'bin', 'agy.cmd'),
    '/opt/homebrew/bin/agy',
    '/usr/local/bin/agy',
  ]);
}

function detectGeminiCliEmailAndAuth(): { loggedIn: boolean; email?: string } {
  const home = os.homedir();
  const geminiDir = path.join(home, '.gemini');
  let email: string | undefined;

  const accountsPath = path.join(geminiDir, 'google_accounts.json');
  if (fs.existsSync(accountsPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(accountsPath, 'utf-8')) as {
        active?: string;
      };
      if (parsed.active && typeof parsed.active === 'string' && parsed.active.includes('@')) {
        email = parsed.active.trim();
      }
    } catch {
      // ignore
    }
  }

  // Note: Google deprecated individual OAuth in @google/gemini-cli in favor of Antigravity (`agy`).
  // Only consider gemini-cli ready when oauth_creds.json exists AND a GCP project is configured.
  const oauthCredsPath = path.join(geminiDir, 'oauth_creds.json');
  const hasOauthCreds = fs.existsSync(oauthCredsPath) && fs.statSync(oauthCredsPath).size > 40;
  const hasProject = Boolean(
    process.env.GOOGLE_CLOUD_PROJECT?.trim() ||
      process.env.GOOGLE_CLOUD_PROJECT_ID?.trim() ||
      getSettings().gcpProjectId?.trim(),
  );

  return {
    loggedIn: hasOauthCreds && hasProject,
    email,
  };
}

function detectAgyCliStatus(agyCliPath?: string, forceRefresh = false): {
  loggedIn: boolean;
  quotaSummary?: string;
} {
  if (!agyCliPath) return { loggedIn: false };
  const now = Date.now();
  if (!forceRefresh && cachedAgyUsage && now - cachedAgyUsage.checkedAt < 60_000) {
    return {
      loggedIn: cachedAgyUsage.loggedIn,
      quotaSummary: cachedAgyUsage.quotaSummary,
    };
  }
  try {
    const out = execFileSync(agyCliPath, ['usage'], {
      timeout: 7000,
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf-8',
      shell: execNeedsShell(agyCliPath),
    });
    const clean = out.replace(/\u001b\[[0-9;]*[A-Za-z]/g, '').replace(/\r/g, '\n');
    const loggedIn = /Quota:|Gemini Models/i.test(clean);
    let quotaSummary: string | undefined;
    if (loggedIn) {
      const wk = clean.match(/Gemini Models\s+Weekly Limit Remaining\s+(\d+%)/i)?.[1];
      const fh = clean.match(/Gemini Models\s+Five Hour Limit Remaining\s+(\d+%)/i)?.[1];
      const parts = [wk ? `週額度 ${wk}` : '', fh ? `5h ${fh}` : ''].filter(Boolean);
      if (parts.length > 0) quotaSummary = parts.join(' · ');
    }
    cachedAgyUsage = { loggedIn, quotaSummary, checkedAt: now };
    return { loggedIn, quotaSummary };
  } catch {
    cachedAgyUsage = { loggedIn: false, checkedAt: now };
    return { loggedIn: false };
  }
}

function detectGcloudEmail(): string | undefined {
  const now = Date.now();
  if (cachedGcloudAccount && now - cachedGcloudAccount.checkedAt < 30_000) {
    return cachedGcloudAccount.email || undefined;
  }
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const gcloudBin = findExecutable(['gcloud'], [
    '/opt/homebrew/bin/gcloud',
    '/opt/homebrew/share/google-cloud-sdk/bin/gcloud',
    '/usr/local/bin/gcloud',
    path.join(localAppData, 'Google', 'Cloud SDK', 'google-cloud-sdk', 'bin', 'gcloud.cmd'),
  ]);
  if (!gcloudBin) return undefined;
  try {
    const out = execFileSync(gcloudBin, ['config', 'get-value', 'account'], {
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore'],
      encoding: 'utf-8',
      shell: execNeedsShell(gcloudBin),
    }).trim();
    const email = out && out.includes('@') && out !== '(unset)' ? out : '';
    cachedGcloudAccount = { email, checkedAt: now };
    return email || undefined;
  } catch {
    cachedGcloudAccount = { email: '', checkedAt: now };
    return undefined;
  }
}

export function getGeminiAccountStatus(forceRefresh = false): GeminiAccountStatus {
  const settings = getSettings();
  const geminiCliPath = findGeminiCliPath();
  const agyCliPath = findAgyCliPath();
  const geminiAuth = detectGeminiCliEmailAndAuth();
  const agyStatus = detectAgyCliStatus(agyCliPath, forceRefresh);
  const agyLoggedIn = Boolean(agyCliPath && agyStatus.loggedIn);
  const detectedGcloudEmail = detectGcloudEmail();
  const hasApiKey = Boolean(resolveApiKey());
  const preferGeminiAccountCli = settings.preferGeminiAccountCli !== false;

  const accountEmail =
    settings.geminiAccountEmail?.trim() ||
    geminiAuth.email ||
    detectedGcloudEmail ||
    '';

  let activeEngine: GeminiAccountEngine | 'none' = 'none';
  let activeEngineLabel = '尚未登入 Antigravity / Gemini 帳號';

  // Priority #1: Official Google Antigravity CLI (`agy`) — Gemini 4 Neon / Hydrogen at $0 API cost!
  if (preferGeminiAccountCli && agyCliPath && agyLoggedIn) {
    activeEngine = 'agy-cli';
    const who = accountEmail ? `${accountEmail} · ` : '';
    const quota = agyStatus.quotaSummary ? ` · ${agyStatus.quotaSummary}` : '';
    activeEngineLabel = `Antigravity · Gemini 4 Neon 直連（${who}$0 API 計費${quota}）`;
  } else if (preferGeminiAccountCli && geminiCliPath && geminiAuth.loggedIn) {
    activeEngine = 'gemini-cli';
    activeEngineLabel = `Gemini CLI (GCP) 直連（${geminiAuth.email || accountEmail || '已登入'} · $0 API 計費）`;
  } else if (hasApiKey) {
    activeEngine = 'gemini-api';
    activeEngineLabel = `Gemini API（${settings.translationModel || 'gemini-4-neon'}）`;
  } else if (agyCliPath) {
    activeEngine = 'none';
    activeEngineLabel = '已安裝 Antigravity CLI，請點擊「登入我的 Gemini 帳號」完成 Google 授權';
  }

  return {
    accountEmail,
    detectedGcloudEmail,
    detectedGeminiCliEmail: geminiAuth.email,
    preferGeminiAccountCli,
    geminiCliInstalled: Boolean(geminiCliPath),
    geminiCliPath,
    geminiCliLoggedIn: Boolean(geminiCliPath && geminiAuth.loggedIn),
    agyCliInstalled: Boolean(agyCliPath),
    agyCliPath,
    agyCliLoggedIn: agyLoggedIn,
    hasApiKey,
    activeEngine,
    activeEngineLabel,
    platform: process.platform,
  };
}

/**
 * Builds a POSIX-safe shell command string for interactive OAuth login in Terminal,
 * validating user inputs and single-quoting every interpolated token so zero shell
 * expansion (`$()`, backticks, `;`, quotes, backslashes) is possible.
 */
export function buildGeminiLoginShellCommand(opts: {
  provider?: 'gemini-cli' | 'agy-cli';
  email?: string;
  gcpProjectId?: string;
  agyCliPath?: string | null;
  geminiCliPath?: string | null;
}): string {
  const safeEmail = validateAccountEmail(opts.email);
  const safeProject = validateGcpProjectId(opts.gcpProjectId);
  const provider = opts.provider || 'agy-cli';

  if (provider === 'agy-cli' && opts.agyCliPath) {
    return [
      'clear',
      `printf '%s\\n' ${shellQuote('=== Vyutpatti · 連結 Google Antigravity / Gemini 4 帳號（$0 API 計費）===')}`,
      safeEmail
        ? `printf '%s\\n' ${shellQuote(`請在瀏覽器選擇您的 Google 帳號：${safeEmail}`)}`
        : `printf '%s\\n' ${shellQuote('請在瀏覽器完成 Google 帳號授權')}`,
      "printf '\\n'",
      `${shellQuote(opts.agyCliPath)} login`,
    ].join('; ');
  }

  if (opts.geminiCliPath) {
    return [
      'clear',
      `printf '%s\\n' ${shellQuote('=== Vyutpatti · Gemini CLI (GCP Enterprise) 登入 ===')}`,
      safeEmail ? `printf '%s\\n' ${shellQuote(`請在瀏覽器選擇：${safeEmail}`)}` : '',
      'unset GEMINI_API_KEY GOOGLE_API_KEY',
      safeProject ? `export GOOGLE_CLOUD_PROJECT=${shellQuote(safeProject)}` : '',
      shellQuote(opts.geminiCliPath),
    ]
      .filter(Boolean)
      .join('; ');
  }

  return `printf '%s\\n' ${shellQuote('本機尚未偵測到 Antigravity CLI (agy)，請先安裝 Google Antigravity（https://antigravity.google）。')}`;
}

/**
 * Saves preferred Google account email locally (settings.json) and launches the official
 * Google OAuth login flow in macOS Terminal so the user signs in directly with their own
 * Google / Gemini account (e.g. university/personal Google Workspace account).
 */
export function launchGeminiAccountLogin(params: {
  email?: string;
  provider?: 'gemini-cli' | 'agy-cli';
}): { launched: boolean; command: string; message: string; status: GeminiAccountStatus } {
  const email = validateAccountEmail(params.email);
  if (email) {
    saveSettings({ geminiAccountEmail: email, preferGeminiAccountCli: true });
  }

  const provider = params.provider || 'agy-cli';
  const geminiCliPath = findGeminiCliPath();
  const agyCliPath = findAgyCliPath();
  if (provider === 'agy-cli' && agyCliPath) {
    cachedAgyUsage = null;
  }

  const rawGcpProject =
    getSettings().gcpProjectId?.trim() || process.env.GOOGLE_CLOUD_PROJECT?.trim() || '';
  let safeGcpProject = '';
  try {
    safeGcpProject = validateGcpProjectId(rawGcpProject);
  } catch {
    safeGcpProject = '';
  }

  const shellCmd = buildGeminiLoginShellCommand({
    provider,
    email,
    gcpProjectId: safeGcpProject,
    agyCliPath,
    geminiCliPath,
  });

  if (process.platform === 'darwin') {
    try {
      execFileSync(
        '/usr/bin/osascript',
        [
          '-e',
          'on run argv',
          '-e',
          'tell application "Terminal" to activate',
          '-e',
          'tell application "Terminal" to do script (item 1 of argv)',
          '-e',
          'end run',
          '--',
          shellCmd,
        ],
        { timeout: 8000, stdio: ['ignore', 'pipe', 'pipe'] },
      );
      return {
        launched: true,
        command: shellCmd,
        message: email
          ? `已為您開啟終端機登入流程！請在瀏覽器選擇「${email}」完成 Google 授權，完成後點擊「刷新連線狀態」即可開始 @Gemini 全自動處理。`
          : '已為您開啟終端機登入流程！請在瀏覽器完成 Google 帳號授權，完成後點擊「刷新連線狀態」即可。',
        status: getGeminiAccountStatus(),
      };
    } catch {
      // fall through to manual command
    }
  }

  return {
    launched: false,
    command: shellCmd,
    message: '請在您的本機終端機執行下方指令完成 Google 帳號 OAuth 登入，完成後點擊「刷新連線狀態」。',
    status: getGeminiAccountStatus(),
  };
}

/**
 * Runs a single prompt directly through the user's connected Gemini Account engine,
 * strictly prioritizing Gemini models:
 *   1. Official `gemini` CLI (Google Account OAuth, $0 API billing)
 *   2. Antigravity `agy` CLI (`--model gemini-4-neon`, $0 API billing)
 *   3. Gemini API fallback (only when explicitly allowed or requested)
 */
export async function runPromptWithGeminiAccount(params: {
  prompt: string;
  preferredEngine?: GeminiAccountEngine | 'auto';
  allowApiFallback?: boolean;
  geminiCliModel?: string;
  apiModel?: string;
  thinkingMode?: 'auto' | 'low' | 'medium' | 'high';
  signal?: AbortSignal;
  onDelta?: (chunk: string) => void;
  onStatus?: (msg: string) => void;
}): Promise<{ text: string; engine: GeminiAccountEngine; modelUsed: string }> {
  const status = getGeminiAccountStatus();
  let engine: GeminiAccountEngine | 'none' =
    params.preferredEngine && params.preferredEngine !== 'auto'
      ? params.preferredEngine
      : status.hasApiKey
        ? 'gemini-api'
        : status.activeEngine;

  // Helper to resolve adaptive thinking effort ('low' | 'medium' | 'high') from prompt complexity
  const resolveEffort = (): 'low' | 'medium' | 'high' => {
    if (params.thinkingMode === 'low' || params.thinkingMode === 'medium' || params.thinkingMode === 'high') {
      return params.thinkingMode;
    }
    const hasHeavyPhilology =
      /[\u0F00-\u0FFF\u0900-\u097F]|\uD81C[\uDC00-\uDFFF]|\uD81D[\uDC00-\uDFFF]|\uD81E[\uDC00-\uDFFF]|\uD820[\uDC00-\uDFFF]/.test(
        params.prompt,
      );
    if (params.prompt.length > 14_000 || (hasHeavyPhilology && params.prompt.length > 5_000)) {
      return 'medium';
    }
    return 'low';
  };
  const effort = resolveEffort();

  // Respect explicit user choice cleanly; only fall back if unavailable and fallback is allowed
  if (engine === 'gemini-api' && !status.hasApiKey) {
    if (status.agyCliInstalled && status.agyCliLoggedIn) engine = 'agy-cli';
    else if (status.geminiCliInstalled && status.geminiCliLoggedIn) engine = 'gemini-cli';
    else {
      throw new Error('尚未設定 Gemini API Key，請於底部「設定」填入，或切換為 Antigravity 帳號引擎。');
    }
  }
  if (engine === 'agy-cli' && (!status.agyCliInstalled || !status.agyCliLoggedIn)) {
    if (params.allowApiFallback && status.hasApiKey) engine = 'gemini-api';
    else if (status.geminiCliInstalled && status.geminiCliLoggedIn) engine = 'gemini-cli';
    else {
      throw new Error(
        '尚未完成 Antigravity 帳號登入。請先點擊「登入/切換帳號」，或切換為「Gemini API 直連」。',
      );
    }
  }
  if (engine === 'gemini-cli' && (!status.geminiCliInstalled || !status.geminiCliLoggedIn)) {
    if (params.allowApiFallback && status.hasApiKey) engine = 'gemini-api';
    else if (status.agyCliInstalled && status.agyCliLoggedIn) engine = 'agy-cli';
    else {
      throw new Error(
        'Google 已停止個人帳號登入舊版 Gemini CLI。請改選「Gemini API 直連」或「Antigravity 帳號」。',
      );
    }
  }
  if (engine === 'none') {
    if (status.hasApiKey) {
      engine = 'gemini-api';
    } else {
      throw new Error(
        '尚未設定 Gemini API Key 或連結帳號。請設定 API Key 或登入 Antigravity 帳號。',
      );
    }
  }

  // Engine: Official Google Antigravity CLI (`agy`) pinned to chosen Gemini 4 model + thinking effort
  if (engine === 'agy-cli' && status.agyCliPath) {
    const rawRequested = (params.geminiCliModel || params.apiModel || '').trim();
    const validAgyModels = new Set([
      'gemini-4-neon-low',
      'gemini-4-neon-medium',
      'gemini-4-neon-high',
      'gemini-4-neon-xhigh',
      'gemini-4-hydrogen-low',
      'gemini-4-hydrogen-medium',
      'gemini-4-hydrogen-high',
      'gemini-4-carbon-low',
      'gemini-4-carbon-medium',
      'gemini-4-carbon-high',
    ]);
    let agyModel = `gemini-4-neon-${effort}`;
    if (validAgyModels.has(rawRequested)) {
      agyModel = rawRequested;
    } else if (
      rawRequested === 'gemini-4-neon' ||
      rawRequested === 'gemini-4-hydrogen' ||
      rawRequested === 'gemini-4-carbon'
    ) {
      agyModel = `${rawRequested}-${effort}`;
    }

    params.onStatus?.(
      `正在透過 Antigravity 帳號調用 ${agyModel}（思考：${effort} · $0 API 計費）…`,
    );
    const output = await spawnAndCollect({
      bin: status.agyCliPath,
      args: [
        '--model',
        agyModel,
        '--disable-slash-commands',
        '--output-format',
        'text',
        '--print',
        params.prompt,
      ],
      env: process.env,
      signal: params.signal,
      onDelta: params.onDelta,
      timeoutMs: 420_000,
    });
    return {
      text: output,
      engine: 'agy-cli',
      modelUsed: agyModel,
    };
  }

  // Engine 2: Legacy @google/gemini-cli (for GCP / Enterprise project accounts)
  if (engine === 'gemini-cli' && status.geminiCliPath) {
    const cliModel = params.geminiCliModel?.trim() || '';
    const args: string[] = [
      '-p',
      '請嚴格依照標準輸入（stdin）提供的全部指令與原文內容處理，並直接輸出規定格式的結果，不要加入多餘寒暄或系統說明。',
      '--output-format',
      'text',
    ];
    if (cliModel && cliModel !== 'auto' && !cliModel.startsWith('gemini-4-')) {
      args.push('-m', cliModel);
    }

    const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
    delete cleanEnv.GEMINI_API_KEY;
    delete cleanEnv.GOOGLE_API_KEY;
    const rawGcpProject = getSettings().gcpProjectId?.trim();
    if (rawGcpProject && !cleanEnv.GOOGLE_CLOUD_PROJECT) {
      try {
        const safeProject = validateGcpProjectId(rawGcpProject);
        if (safeProject) cleanEnv.GOOGLE_CLOUD_PROJECT = safeProject;
      } catch {
        // ignore invalid stored project id
      }
    }

    params.onStatus?.(
      `正在透過 Gemini CLI (GCP · ${status.detectedGeminiCliEmail || status.accountEmail || 'OAuth'}) 處理…`,
    );

    const output = await spawnAndCollect({
      bin: status.geminiCliPath,
      args,
      stdinText: params.prompt,
      env: cleanEnv,
      signal: params.signal,
      onDelta: params.onDelta,
      timeoutMs: 360_000,
    });

    return {
      text: output,
      engine: 'gemini-cli',
      modelUsed: cliModel || 'gemini-account-default',
    };
  }

  // Engine: Direct Official Gemini API
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('找不到可用的 Gemini API Key。請於底部「設定」填入 API Key，或切換為 Antigravity 引擎。');
  }
  const settings = getSettings();
  const rawApiModel = (params.apiModel || params.geminiCliModel || '').trim();
  // Strip any agy effort suffix like -low/-medium/-high if passed
  const normalizedApiModel = rawApiModel
    .replace(/-(?:low|medium|high|xhigh)$/i, '')
    .trim();
  const model =
    normalizedApiModel && normalizedApiModel !== 'auto'
      ? normalizedApiModel
      : settings.translationModel || 'gemini-4-neon';
  const thinkingLevel = sanitizeThinkingLevelForModel(model, effort);
  params.onStatus?.(`正在直連官方 Gemini API（${model} · 思考：${thinkingLevel}）處理…`);

  const ai = new GoogleGenAI({ apiKey });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const stream = await (ai.interactions as any).create({
    model,
    input: params.prompt,
    generation_config: {
      thinking_level: thinkingLevel,
    },
    stream: true,
  });

  let fullText = '';
  let usage: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
    total_cached_tokens?: number;
  } | undefined;

  for await (const event of stream) {
    if (params.signal?.aborted) {
      throw new Error('使用者已中止處理。');
    }
    if (event.event_type === 'step.delta' && event.delta?.type === 'text' && typeof event.delta.text === 'string') {
      fullText += event.delta.text;
      params.onDelta?.(event.delta.text);
    } else if (event.event_type === 'interaction.completed' && event.interaction?.usage) {
      usage = event.interaction.usage;
    }
  }

  if (usage) {
    recordUsage({
      feature: 'text_translate',
      model,
      usage,
      googleSearchUsed: false,
      label: '@Gemini 自動處理備援',
    });
  }

  return {
    text: fullText.trim(),
    engine: 'gemini-api',
    modelUsed: model,
  };
}

function spawnAndCollect(opts: {
  bin: string;
  args: string[];
  stdinText?: string;
  env: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  onDelta?: (chunk: string) => void;
  timeoutMs: number;
}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(opts.bin, opts.args, {
      env: opts.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: execNeedsShell(opts.bin),
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      reject(err);
    };

    const onAbort = () => {
      fail(new Error('使用者已中止 @Gemini 處理。'));
    };

    if (opts.signal?.aborted) {
      onAbort();
      return;
    }
    opts.signal?.addEventListener('abort', onAbort, { once: true });

    const timer = setTimeout(() => {
      fail(new Error(`@Gemini 單批執行逾時（>${Math.round(opts.timeoutMs / 1000)} 秒）。`));
    }, opts.timeoutMs);

    child.stdout.setEncoding('utf-8');
    child.stderr.setEncoding('utf-8');

    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
      opts.onDelta?.(chunk);
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });

    child.on('error', (err) => {
      fail(new Error(`無法啟動本機 Gemini CLI：${err.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      cleanup();
      const cleanOut = stdout
        .replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '')
        .trim();
      if (code === 0 && cleanOut) {
        resolve(cleanOut);
      } else {
        const cleanErr = stderr.replace(/\u001b\[[0-9;]*[a-zA-Z]/g, '').trim();
        if (/sign in|login|auth|unauthenticated|credentials/i.test(cleanErr + cleanOut)) {
          reject(
            new Error(
              '您的 Google / Gemini 帳號尚未完成登入或登入已過期，請點擊「登入我的 Gemini 帳號」重新授權。',
            ),
          );
        } else {
          reject(
            new Error(
              `本機 Gemini 執行失敗（exit ${code}）：${(cleanErr || cleanOut || '無輸出').slice(0, 320)}`,
            ),
          );
        }
      }
    });

    if (opts.stdinText !== undefined) {
      child.stdin.write(opts.stdinText, 'utf-8');
    }
    child.stdin.end();
  });
}

function parseOutputToParagraphs(rawOutput: string): ParagraphItem[] {
  const raw = rawOutput.trim();
  if (!raw) return [];
  if (raw.includes('<<<PAIR')) {
    const parsed = parseGeminiPairOutput(raw);
    if (parsed.length > 0) return parsed;
  }
  const jsonMatch = raw.match(/\[[\s\S]*\]/);
  if (jsonMatch) {
    try {
      const arr = JSON.parse(jsonMatch[0]) as Array<{
        kind?: ParagraphItem['kind'];
        headingLevel?: number;
        noteId?: string;
        noteType?: 'footnote' | 'endnote';
        pageRange?: string;
        source?: string;
        translation?: string;
      }>;
      if (Array.isArray(arr)) {
        const mapped = arr
          .filter((x) => x && (x.source || x.translation))
          .map((x, i) => ({
            id: randomUUID(),
            index: i,
            kind: x.kind || 'paragraph',
            headingLevel: x.headingLevel,
            noteId: x.noteId,
            noteType: x.noteType,
            pageRange: x.pageRange,
            source: String(x.source || '').trim(),
            translation: String(x.translation || '').trim(),
          }));
        if (mapped.length > 0) return mapped;
      }
    } catch {
      // fall through
    }
  }
  return parseBilingualMarkdown(raw).paragraphs;
}

function containsPrimaryPhilologicalScript(text: string): boolean {
  if (!text) return false;
  // Tibetan Unicode (U+0F00..U+0FFF), Tangut (U+17000..U+187FF), Devanagari (U+0900..U+097F)
  if (/[\u0F00-\u0FFF\u0900-\u097F]|\uD81C[\uDC00-\uDFFF]|\uD81D[\uDC00-\uDFFF]|\uD81E[\uDC00-\uDFFF]|\uD820[\uDC00-\uDFFF]|\uD821[\uDC00-\uDFFF]/.test(text)) {
    return true;
  }
  // Tibetan Wylie sequences (multiple Tibetan syllables with shad / grammatical particles)
  const wylieMarkers =
    text.match(
      /\b(rgyal|sangs|rgyas|byang|chub|sems|dpa'|chos|shes|rab|phyir|kyis|gyis|kyi|gyi|rnams|dang|zhes|ces|gsung|bshad|nyid|med|par|pa'i|ba'i|stong|rten|'brel|sgra|sbyor)\b/g,
    ) || [];
  if (wylieMarkers.length >= 3) return true;
  // Sanskrit IAST diacritics dense enough to indicate a primary quotation
  const iastChars = text.match(/[āīūṛṝḷḹṃḥṅñṭḍṇśṣ]/gi) || [];
  if (iastChars.length >= 5 && text.length >= 25) return true;
  return false;
}

function buildLeipzigGlossAccountPrompt(params: {
  title: string;
  instruction: string;
  text: string;
  preprocessedHint?: string;
}): string {
  const isEn = (getSettings().appLanguage || 'zh') === 'en';
  if (isEn) {
    return `You are a philologist and historical-comparative linguist specializing in Sanskrit, Classical Tibetan, and Tangut.
Strictly follow **Leipzig Glossing Rules** to produce \`\`\`gloss blocks ready for LaTeX / Obsidian / Typst from "${params.title}".

[User Instructions]
${params.instruction}
${params.preprocessedHint ? `\n[Local Preprocessing Reference (verify & refine)]\n${params.preprocessedHint}\n` : ''}
[Strict Format]
1. Split multi-clause passages into separate \`\`\`gloss blocks numbered \`\\num Sentence 1\`, \`\\num Sentence 2\`, etc.
2. Each \`\`\`gloss block MUST have 6 lines with **100% 1:1 token alignment** across \`\\gla\`, \`\\glb\`, and \`\\glc\`:
\`\`\`gloss
\\num Sentence 1
\\ex Proofread original text (space-free Tibetan Unicode ending in །; Sanskrit Devanagari or IAST; Tangut Unicode)
\\gla Space-segmented original tokens (count = N)
\\glb Token-by-token transliteration/reconstruction (hyphenated EWTS Wylie for Tibetan; IAST for Sanskrit; GX2024.11 or GHC for Tangut; count = N)
\\glc Token-by-token concise English lexical glosses + pure Leipzig grammatical labels (for Tangut V4 Rgyalrongic-adapted standard: '-' verbal affixes, '=' phrase/clause-edge enclitics like =GEN/=OBJ/=TOP/=COND/=SFP/=NMLZ/=PL/=INDF attached to host as wet=TOP, '~' reduplication ~RED, bare QUOT/COP without '=', pure Tangut Unicode in \\gla; NEVER hybrid tags like of.GEN; attend to verbal volitionality/heteronomy—e.g. Tangut 𗔘 = non-volitional 'hear.NVOL' matching Tibetan ཐོས་ thos—and transitivity; wrap tokens with spaces in [...]; count = N)
\\ft "Clear, fluent academic English translation strictly respecting the source language's own syntactic structure (no ** bold)"
\`\`\`
3. Output ONLY the \`\`\`gloss blocks (plus at most 1–2 concise sentences of critical syntactic notes at the end if helpful), with zero preamble.

[Source Text]
${params.text}`;
  }
  return `你是專精梵語（Sanskrit）、古典藏語（Classical Tibetan）與西夏語（Tangut）的語文學與歷史比較語言學專家。
請針對以下來自《${params.title}》的原典引文，嚴格依照 **萊比錫標注規則（Leipzig Glossing Rules）** 輸出可直接渲染並匯出至 LaTeX / Obsidian / Typst 的 \`\`\`gloss 代碼塊。

【使用者補充要求】
${params.instruction}
${params.preprocessedHint ? `\n【本機預處理參考（可校對修正）】\n${params.preprocessedHint}\n` : ''}
【嚴格格式規範】
1. 若原典包含多個分句（如以 །、/、。、，分隔），請拆分為多個獨立的 \`\`\`gloss 區塊，依序標記 \`\\num 第 1 句\`、\`\\num 第 2 句\`……。
2. 每個 \`\`\`gloss 區塊必須嚴格包含以下 6 行，且 \`\\gla\`、\`\\glb\`、\`\\glc\` 三行的詞項數量必須 **100% 精確一對一對齊**：
\`\`\`gloss
\\num 第 1 句
\\ex 完整校對後原典文本（藏文須轉為無空格標準藏文 Unicode 並以 ། 結尾；梵文保留天城體或標準 IAST；西夏文保留標準 Unicode）
\\gla 以空白切分的逐詞原典（詞數 = N）
\\glb 逐詞拉丁轉寫或擬音（藏文用連字號 EWTS Wylie 如 rab-tu-byung-ba'i；梵文用 IAST；西夏文用龔勳 GX2024.11 或龔煌城 GHC 擬音；詞數 = N）
\\glc 逐詞現代繁體中文釋義＋純粹萊比錫語法標籤（西夏語依 V4 向門微調標準：- 標動詞詞綴、= 標短語／小句右緣非獨立語素如 =GEN/=OBJ/=TOP/=COND/=SFP/=NMLZ/=PL/=INDF 並與宿主拼連如 濕=TOP、~ 標詞幹重疊 ~RED、QUOT/COP 獨立不標 =、\\gla 維持純淨西夏字串；嚴禁「之.GEN」「於.LOC」「以.INS」等偽古文混合標籤；須注意動詞意願性［如西夏文 𗔘 為非意願「聽到.NVOL」，對應藏語 ཐོས་］與及物性；單一詞項內若含空格則以 [...] 包裹；詞數 = N）
\\ft “在無佛教專有名詞時一律使用流暢明白的現代漢語翻譯（同時嚴格忠實於西夏語／原典自身句法結構），嚴禁刻意造古文或使用「是以」等仿古語；僅保留確切佛教術語（使用中文雙引號，勿加粗體星號）”
\`\`\`
3. 僅輸出 \`\`\`gloss 區塊（若有極關鍵語法說明，可在最後附 1–2 句簡要按語），不要加寒暄或開場白。

【待標註原典】
${params.text}`;
}

export interface AutoRunProgressCallbacks {
  onStatus: (message: string, progress?: { current: number; total: number; engine?: string }) => void;
  onDelta?: (text: string) => void;
  onBatchDone?: (info: {
    batchIndex: number;
    totalBatches: number;
    addedCount: number;
    docId: string;
  }) => void;
}

/**
 * Fully automatic end-to-end execution of a BridgeTaskRecord using the user's connected
 * Google / Gemini account (no manual prompt copy-pasting!).
 */
export async function autoRunBridgeTask(params: {
  taskId: string;
  preferredEngine?: GeminiAccountEngine | 'auto';
  allowApiFallback?: boolean;
  geminiCliModel?: string;
  apiModel?: string;
  thinkingMode?: 'auto' | 'low' | 'medium' | 'high';
  mode?: 'append' | 'replace';
  signal?: AbortSignal;
  callbacks: AutoRunProgressCallbacks;
}): Promise<{
  task: BridgeTaskRecord;
  doc?: DocumentRecord;
  review?: LiteratureReviewRecord;
  engineUsed: GeminiAccountEngine;
  modelUsed: string;
  processedCount: number;
}> {
  const task = getBridgeTask(params.taskId);
  if (!task) {
    throw new Error('找不到指定的處理任務。');
  }

  const nowStart = new Date().toISOString();
  task.status = 'in_progress';
  task.updatedAt = nowStart;
  upsertBridgeTask(task);

  let engineUsed: GeminiAccountEngine = 'gemini-cli';
  let modelUsed = 'gemini-account-default';
  let processedCount = 0;

  try {
    // --- Mode A: Automatic Leipzig Gloss for primary-text paragraphs in a document ---
    if (task.action === 'leipzig_gloss') {
      const doc = task.docId ? getDocument(task.docId) : null;
      if (doc && doc.paragraphs.length > 0) {
        const targets = doc.paragraphs.filter(
          (p) =>
            !p.glossMarkdown &&
            p.kind !== 'heading' &&
            containsPrimaryPhilologicalScript(p.source),
        );
        if (targets.length === 0) {
          task.status = 'completed';
          task.completedAt = new Date().toISOString();
          task.resultSummary = '此文獻內所有梵／藏／西夏原典段落皆已完成萊比錫標註，無需重複處理。';
          upsertBridgeTask(task);
          return { task, doc, engineUsed, modelUsed, processedCount: 0 };
        }

        const total = targets.length;
        params.callbacks.onStatus(
          `偵測到 ${total} 個含梵／藏／西夏原典的段落，開始由 @Gemini 逐段生成萊比錫標註…`,
          { current: 0, total },
        );

        for (let i = 0; i < targets.length; i++) {
          if (params.signal?.aborted) throw new Error('使用者已中止處理。');
          const para = targets[i];
          params.callbacks.onStatus(
            `正在為 §${para.index + 1}${para.pageRange ? `（${para.pageRange}）` : ''} 生成萊比錫 Gloss（${i + 1}/${total}）…`,
            { current: i + 1, total },
          );

          let preprocessedHint = '';
          try {
            const pre = await preprocessWithVakbod(para.source, 'auto');
            if (pre.usedVakbod) {
              preprocessedHint = [
                pre.normalized && pre.normalized !== para.source ? `正規化文本：${pre.normalized}` : '',
                pre.transliteration ? `轉寫／擬音參考：${pre.transliteration}` : '',
                pre.tangutHints ? `西夏本地詞庫提示：\n${pre.tangutHints}` : '',
              ]
                .filter(Boolean)
                .join('\n');
            }
          } catch {
            // optional local helper
          }

          const prompt = buildLeipzigGlossAccountPrompt({
            title: doc.title,
            instruction: task.instruction,
            text: para.source,
            preprocessedHint,
          });

          const res = await runPromptWithGeminiAccount({
            prompt,
            preferredEngine: params.preferredEngine,
            allowApiFallback: params.allowApiFallback,
            geminiCliModel: params.geminiCliModel,
            apiModel: params.apiModel,
            thinkingMode: params.thinkingMode,
            signal: params.signal,
            onDelta: params.callbacks.onDelta,
            onStatus: (msg) => params.callbacks.onStatus(msg, { current: i + 1, total }),
          });
          engineUsed = res.engine;
          modelUsed = res.modelUsed;

          const glossOut = res.text.trim();
          if (glossOut.includes('```gloss') || glossOut.includes('\\gla')) {
            const normalizedGloss = glossOut.includes('```gloss')
              ? glossOut
              : `\`\`\`gloss\n${glossOut}\n\`\`\``;
            // Re-read fresh doc before writing to preserve concurrent edits
            const freshDoc = getDocument(doc.id) || doc;
            const freshPara = freshDoc.paragraphs.find((x) => x.id === para.id);
            if (freshPara) {
              freshPara.glossMarkdown = normalizedGloss;
              freshDoc.updatedAt = new Date().toISOString();
              saveDocument(freshDoc);
              processedCount += 1;
              params.callbacks.onBatchDone?.({
                batchIndex: i + 1,
                totalBatches: total,
                addedCount: 1,
                docId: freshDoc.id,
              });
            }
          }
        }

        const finalDoc = getDocument(doc.id) || doc;
        task.status = 'completed';
        task.completedAt = new Date().toISOString();
        task.resultSummary = `已透過 @Gemini（${engineUsed}）自動完成 ${processedCount} 段梵／藏／西夏萊比錫標註`;
        task.updatedAt = task.completedAt;
        upsertBridgeTask(task);
        return { task, doc: finalDoc, engineUsed, modelUsed, processedCount };
      }
    }

    // --- Mode B: Literature Review directly via connected Gemini Account ---
    if (task.action === 'literature_review') {
      const hmstBlock = getStyleGuidePromptBlock('literatureReview');
      const pagesText =
        task.pagesJsonPath && fs.existsSync(task.pagesJsonPath)
          ? (JSON.parse(fs.readFileSync(task.pagesJsonPath, 'utf-8')) as Array<{ page: number; text: string }>)
              .map((p) => `--- p. ${p.page} ---\n${p.text}`)
              .join('\n\n')
              .slice(0, 120_000)
          : '';
      const prompt = `你正在協助 Vyutpatti 學術閱讀器撰寫《${task.title}》的專業文獻綜述。\n${hmstBlock}\n\n【使用者要求】\n${task.instruction}\n\n【文獻內容】\n${pagesText}`;
      params.callbacks.onStatus('正在透過您的 Gemini 帳號撰寫專業文獻綜述…', { current: 1, total: 1 });
      const res = await runPromptWithGeminiAccount({
        prompt,
        preferredEngine: params.preferredEngine,
        allowApiFallback: params.allowApiFallback,
        geminiCliModel: params.geminiCliModel,
        apiModel: params.apiModel,
        thinkingMode: params.thinkingMode,
        signal: params.signal,
        onDelta: params.callbacks.onDelta,
        onStatus: (msg) => params.callbacks.onStatus(msg, { current: 1, total: 1 }),
      });
      engineUsed = res.engine;
      modelUsed = res.modelUsed;

      const now = new Date().toISOString();
      const review: LiteratureReviewRecord = {
        id: `rev-${randomUUID().slice(0, 8)}`,
        title: `文獻綜述：${task.title}`,
        selectedDocIds: task.docId ? [task.docId] : [],
        selectedDocTitles: [task.title],
        organizationMode: 'both',
        discipline: 'auto',
        includeUserNotes: true,
        usedGoogleSearch: false,
        model: `${engineUsed}:${modelUsed}`,
        content: res.text,
        createdAt: now,
        updatedAt: now,
      };
      const existingReviews = getLiteratureReviews();
      saveLiteratureReviews([review, ...existingReviews]);

      task.status = 'completed';
      task.completedAt = now;
      task.resultSummary = `已透過 @Gemini（${engineUsed}）自動生成文獻綜述並存入「文獻綜述」分頁`;
      task.updatedAt = now;
      upsertBridgeTask(task);
      return { task, review, engineUsed, modelUsed, processedCount: 1 };
    }

    // --- Mode C: Full Translation / HMST Update / Custom Processing (Batch-by-Batch Auto-Write) ---
    const batches = task.geminiWebBatches || [];
    if (batches.length === 0) {
      throw new Error('此任務沒有可處理的文字批次。');
    }

    const pendingBatches = batches.filter((b) => !b.applied);
    const runBatches = pendingBatches.length > 0 ? pendingBatches : batches;
    const totalBatches = runBatches.length;

    let activeDoc: DocumentRecord;
    const loadedDoc = task.docId ? getDocument(task.docId) : null;
    if (loadedDoc) {
      activeDoc = loadedDoc;
    } else {
      const now = new Date().toISOString();
      activeDoc = {
        id: `doc-${randomUUID().slice(0, 10)}`,
        title: task.title,
        sourceLang: 'auto',
        domain: 'buddhist_philology',
        originType: task.sourcePath?.toLowerCase().endsWith('.pdf') ? 'pdf' : 'markdown',
        createdAt: now,
        updatedAt: now,
        paragraphs: [],
      };
      saveDocument(activeDoc);
      task.docId = activeDoc.id;
      task.docTitle = activeDoc.title;
      upsertBridgeTask(task);
    }

    // Preserve existing annotations & glosses by normalized source text when replacing
    const existingMetaBySource = new Map<
      string,
      Pick<ParagraphItem, 'bookmarked' | 'userNote' | 'userNoteUpdatedAt' | 'tags' | 'glossMarkdown'>
    >();
    for (const p of activeDoc.paragraphs) {
      const key = p.source.replace(/\s+/g, ' ').trim().slice(0, 160);
      if (key && (p.bookmarked || p.userNote || p.glossMarkdown || (p.tags && p.tags.length))) {
        existingMetaBySource.set(key, {
          bookmarked: p.bookmarked,
          userNote: p.userNote,
          userNoteUpdatedAt: p.userNoteUpdatedAt,
          tags: p.tags,
          glossMarkdown: p.glossMarkdown,
        });
      }
    }

    const shouldReplaceFirst = params.mode === 'replace' && pendingBatches.length === batches.length;

    for (let i = 0; i < runBatches.length; i++) {
      if (params.signal?.aborted) throw new Error('使用者已中止處理。');
      const batch = runBatches[i];
      params.callbacks.onStatus(
        `正在透過 @Gemini 處理第 ${i + 1}/${totalBatches} 批（${batch.label}）…`,
        { current: i + 1, total: totalBatches },
      );

      const res = await runPromptWithGeminiAccount({
        prompt: batch.prompt,
        preferredEngine: params.preferredEngine,
        allowApiFallback: params.allowApiFallback,
        geminiCliModel: params.geminiCliModel,
        apiModel: params.apiModel,
        thinkingMode: params.thinkingMode,
        signal: params.signal,
        onDelta: params.callbacks.onDelta,
        onStatus: (msg) => params.callbacks.onStatus(msg, { current: i + 1, total: totalBatches }),
      });
      engineUsed = res.engine;
      modelUsed = res.modelUsed;

      const parsedItems = parseOutputToParagraphs(res.text);
      if (parsedItems.length === 0) {
        throw new Error(`第 ${batch.batchIndex} 批（${batch.label}）未能解析出有效雙語段落，已保留先前已完成的批次。`);
      }

      // Restore any preserved bookmarks/notes/glosses
      for (const item of parsedItems) {
        const key = item.source.replace(/\s+/g, ' ').trim().slice(0, 160);
        const savedMeta = existingMetaBySource.get(key);
        if (savedMeta) {
          Object.assign(item, savedMeta);
        }
      }

      const freshDoc: DocumentRecord = getDocument(activeDoc.id) || activeDoc;
      const baseParas = i === 0 && shouldReplaceFirst ? [] : freshDoc.paragraphs;
      const merged: ParagraphItem[] = [
        ...baseParas,
        ...parsedItems.map((p, idx) => ({ ...p, index: baseParas.length + idx })),
      ];
      freshDoc.paragraphs = merged;

      // Update pdfInfo translatedUntilPage if page label has page numbers
      const pageNums = batch.label.match(/\d+/g);
      if (freshDoc.pdfInfo && pageNums && pageNums.length > 0) {
        const lastP = Number(pageNums[pageNums.length - 1]);
        if (Number.isFinite(lastP) && lastP > (freshDoc.pdfInfo.translatedUntilPage || 0)) {
          freshDoc.pdfInfo.translatedUntilPage = Math.min(lastP, freshDoc.pdfInfo.totalPages);
        }
      }

      freshDoc.updatedAt = new Date().toISOString();
      saveDocument(freshDoc);
      activeDoc = freshDoc;

      batch.applied = true;
      processedCount += parsedItems.length;
      task.resultSummary = `已透過 @Gemini（${engineUsed}）寫入 ${processedCount} 段（${i + 1}/${totalBatches} 批完成）`;
      task.updatedAt = new Date().toISOString();
      upsertBridgeTask(task);

      params.callbacks.onBatchDone?.({
        batchIndex: batch.batchIndex,
        totalBatches,
        addedCount: parsedItems.length,
        docId: freshDoc.id,
      });
    }

    const doneNow = new Date().toISOString();
    task.status = 'completed';
    task.completedAt = doneNow;
    task.updatedAt = doneNow;
    task.resultSummary = `已完成！透過 @Gemini（${engineUsed}）共自動寫入 ${processedCount} 段（文檔總計 ${activeDoc.paragraphs.length} 段）`;
    upsertBridgeTask(task);

    return {
      task,
      doc: activeDoc,
      engineUsed,
      modelUsed,
      processedCount,
    };
  } catch (err) {
    task.status = 'failed';
    task.updatedAt = new Date().toISOString();
    task.resultSummary = err instanceof Error ? `處理中斷：${err.message}` : '處理中斷。';
    upsertBridgeTask(task);
    throw err;
  }
}
