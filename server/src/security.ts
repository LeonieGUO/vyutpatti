import type { CorsOptionsDelegate } from 'cors';
import type { NextFunction, Request, Response } from 'express';

const EMAIL_RE = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,63}$/;
const GCP_PROJECT_ID_RE = /^(?:[a-z0-9.-]{1,100}:)?[a-z][a-z0-9-]{4,29}$/;

/**
 * Resolves the TCP bind host for the Express server:
 * - Local desktop installs default strictly to loopback `127.0.0.1` so shared Wi-Fi / LAN peers cannot connect.
 * - Google Cloud Run (`K_SERVICE`) defaults to `0.0.0.0` per container runtime contract.
 * - Users who explicitly want multi-device LAN / Tailscale access can opt in via `VYUTPATTI_ALLOW_LAN=1`
 *   or `VYUTPATTI_HOST` / `HOST` (paired with `VYUTPATTI_ACCESS_PASSWORD`).
 */
export function resolveBindHost(env: NodeJS.ProcessEnv = process.env): string {
  const explicit = (env.VYUTPATTI_HOST || env.HOST || '').trim();
  if (explicit) return explicit;
  const allowLan = (env.VYUTPATTI_ALLOW_LAN || '').trim().toLowerCase();
  if (allowLan === '1' || allowLan === 'true') return '0.0.0.0';
  if (Boolean(env.K_SERVICE?.trim())) return '0.0.0.0';
  return '127.0.0.1';
}

export function isLoopbackBindHost(host?: string | null): boolean {
  const clean = String(host || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '');
  if (!clean) return false;
  if (clean === 'localhost' || clean === '::1' || clean === '::ffff:127.0.0.1') {
    return true;
  }
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(clean);
}

/**
 * Checks whether a raw TCP socket remoteAddress is strictly local loopback.
 * Never consults `X-Forwarded-For` so LAN attackers cannot spoof loopback identity.
 */
export function isLoopbackRemoteAddress(addr?: string | null): boolean {
  if (!addr) return false;
  const clean = String(addr)
    .trim()
    .toLowerCase()
    .replace(/%.+$/, '')
    .replace(/^\[|\]$/g, '');
  if (clean === '::1' || clean === '127.0.0.1' || clean === '::ffff:127.0.0.1') {
    return true;
  }
  return /^(?:::ffff:)?127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(clean);
}

/**
 * Validates whether a browser `Origin` header belongs to this Vyutpatti instance,
 * the local Vite dev/preview frontend (`5173` / `4173`), or an explicit `VYUTPATTI_CORS_ORIGINS` entry.
 */
export function isAllowedBrowserOrigin(
  origin?: string | null,
  reqHost?: string | null,
  serverPort = 3188,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const raw = String(origin || '').trim();
  if (!raw || raw.toLowerCase() === 'null') return false;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }

  const normalizedOrigin = parsed.origin.toLowerCase();

  // 1. Explicit allowlist via VYUTPATTI_CORS_ORIGINS (comma-separated origins)
  const extraRaw = (env.VYUTPATTI_CORS_ORIGINS || '').trim();
  if (extraRaw) {
    for (const item of extraRaw.split(',')) {
      const candidate = item.trim();
      if (!candidate) continue;
      try {
        if (new URL(candidate).origin.toLowerCase() === normalizedOrigin) {
          return true;
        }
      } catch {
        // ignore malformed allowlist entries
      }
    }
  }

  // 2. Same Host header match (covers Cloud Run URL, custom local port, or authenticated LAN host)
  const cleanHost = String(reqHost || '').trim().toLowerCase();
  if (cleanHost && parsed.host.toLowerCase() === cleanHost) {
    return true;
  }

  // 3. Local loopback workbench & Vite dev/preview ports only (blocks arbitrary other local ports)
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const effectivePort = parsed.port || (parsed.protocol === 'https:' ? '443' : '80');
  const allowedLocalPorts = new Set([String(serverPort), '5173', '4173']);
  if (
    (hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1') &&
    allowedLocalPorts.has(effectivePort)
  ) {
    return true;
  }

  return false;
}

/**
 * Dynamic CORS delegate replacing wildcard `cors()` so untrusted websites cannot read API responses.
 */
export function createCorsOptionsDelegate(
  serverPort: number,
  env: NodeJS.ProcessEnv = process.env,
): CorsOptionsDelegate<Request> {
  return (req, callback) => {
    const origin = req.header('Origin');
    if (origin && isAllowedBrowserOrigin(origin, req.header('Host'), serverPort, env)) {
      callback(null, { origin: true, credentials: true });
      return;
    }
    callback(null, { origin: false });
  };
}

/**
 * Blocks cross-origin / drive-by CSRF state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`)
 * to `/api/*` using `Origin`, `Referer`, and `Sec-Fetch-Site` verification before any route runs.
 */
export function createCsrfOriginGuardMiddleware(
  serverPort: number,
  env: NodeJS.ProcessEnv = process.env,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const isApi = req.path === '/api' || req.path.startsWith('/api/');
    if (!isApi) {
      next();
      return;
    }
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const reqHost = req.headers.host;
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const referer = typeof req.headers.referer === 'string' ? req.headers.referer : undefined;
    const secFetchSite = String(req.headers['sec-fetch-site'] || '')
      .trim()
      .toLowerCase();

    if (origin !== undefined) {
      if (!isAllowedBrowserOrigin(origin, reqHost, serverPort, env)) {
        res.status(403).json({
          error: '已拒絕跨來源請求（Origin CSRF 安全防護）。',
        });
        return;
      }
    } else if (referer && referer.trim()) {
      let refererOrigin = '';
      try {
        refererOrigin = new URL(referer).origin;
      } catch {
        res.status(403).json({
          error: '已拒絕無效來源標頭之請求（Referer CSRF 安全防護）。',
        });
        return;
      }
      if (!isAllowedBrowserOrigin(refererOrigin, reqHost, serverPort, env)) {
        res.status(403).json({
          error: '已拒絕跨來源請求（Referer CSRF 安全防護）。',
        });
        return;
      }
    }

    if (
      secFetchSite === 'cross-site' &&
      (!origin || !isAllowedBrowserOrigin(origin, reqHost, serverPort, env))
    ) {
      res.status(403).json({
        error: '已拒絕跨站瀏覽器請求（Sec-Fetch-Site CSRF 安全防護）。',
      });
      return;
    }

    next();
  };
}

/**
 * Defense-in-depth when a desktop user explicitly binds `0.0.0.0` (`VYUTPATTI_ALLOW_LAN=1` or `HOST=0.0.0.0`):
 * refuses all non-loopback LAN `/api/*` requests unless `VYUTPATTI_ACCESS_PASSWORD` is configured.
 */
export function createLanAuthRequirementMiddleware(
  isAuthEnabledFn: () => boolean,
  env: NodeJS.ProcessEnv = process.env,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const isApi = req.path === '/api' || req.path.startsWith('/api/');
    if (!isApi) {
      next();
      return;
    }
    if (Boolean(env.K_SERVICE?.trim())) {
      next();
      return;
    }
    if (req.path === '/api/health' || req.path === '/api/auth/status') {
      next();
      return;
    }
    const remoteAddr = req.socket?.remoteAddress;
    if (!isLoopbackRemoteAddress(remoteAddr) && !isAuthEnabledFn()) {
      res.status(403).json({
        error:
          '為保護私人書庫與未刊語料安全，開啟區網跨設備存取（0.0.0.0）時必須先設定環境變數 VYUTPATTI_ACCESS_PASSWORD。',
        authRequired: true,
      });
      return;
    }
    next();
  };
}

/**
 * Guards host-level administrative endpoints (`/api/shutdown`, `/api/app-update/apply`,
 * `/api/gemini-account/login`, `/api/gemini-account/config`, `/api/storage/switch-dir`):
 * - Disabled on Cloud Run containers.
 * - Strictly restricted to local loopback TCP peers (`127.0.0.1` / `::1`) even when LAN mode is active.
 * - Requires `Content-Type: application/json` on mutations so HTML `<form>` CSRF is impossible even without `Origin`.
 */
export function createLocalHostAdminMiddleware(env: NodeJS.ProcessEnv = process.env) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (Boolean(env.K_SERVICE?.trim())) {
      res.status(403).json({ error: '雲端容器模式不允許執行本機系統管理操作。' });
      return;
    }
    if (!isLoopbackRemoteAddress(req.socket?.remoteAddress)) {
      res.status(403).json({
        error: '此系統管理操作僅允許於本機（127.0.0.1 / localhost）執行，已拒絕區網遠端請求。',
      });
      return;
    }
    const method = req.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        res.status(415).json({
          error: '系統管理端點僅接受 application/json 請求。',
        });
        return;
      }
    }
    next();
  };
}

/**
 * POSIX single-quote shell argument escaper (`sh` / `bash` / `zsh`).
 * Single-quoted POSIX literals perform zero variable, command (`$()`, backtick), or backslash expansion.
 */
export function shellQuote(arg: string): string {
  const s = String(arg);
  if (s.includes('\0')) {
    throw new Error('指令參數包含非法空字元（NUL）。');
  }
  if (s.length === 0) return "''";
  return `'${s.replace(/'/g, "'\\''")}'`;
}

/**
 * Strict whitelist validator for Google / Gemini account email addresses.
 * Rejects shell metacharacters, whitespace, quotes, control bytes, and invalid RFC domains.
 */
export function validateAccountEmail(raw?: string | null): string {
  if (raw === undefined || raw === null) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (trimmed.length > 254 || trimmed.includes('..') || !EMAIL_RE.test(trimmed)) {
    throw new Error('Google 帳號電子郵件格式不正確。');
  }
  return trimmed;
}

/**
 * Strict whitelist validator for Google Cloud Project IDs (`my-project-123` or `domain.com:my-project`).
 * Prevents shell or CLI flag injection when passed to `gcloud` or `GOOGLE_CLOUD_PROJECT`.
 */
export function validateGcpProjectId(raw?: string | null): string {
  if (raw === undefined || raw === null) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (trimmed.endsWith('-') || !GCP_PROJECT_ID_RE.test(trimmed)) {
    throw new Error('GCP Project ID 格式不正確（僅限 6–30 字元之小寫英數與連字號）。');
  }
  return trimmed;
}

/**
 * Lightweight zero-dependency sliding-window rate limiter for `/api/auth/login`.
 */
export function createLoginRateLimiter(opts?: { windowMs?: number; maxFailures?: number }) {
  const windowMs = opts?.windowMs ?? 60_000;
  const maxFailures = opts?.maxFailures ?? 10;
  const failures = new Map<string, number[]>();

  function prune(now: number) {
    if (failures.size < 256) return;
    for (const [key, list] of failures.entries()) {
      const active = list.filter((ts) => now - ts < windowMs);
      if (active.length === 0) failures.delete(key);
      else failures.set(key, active);
    }
  }

  return {
    check(clientKey: string, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
      const key = clientKey || 'unknown';
      const list = (failures.get(key) || []).filter((ts) => now - ts < windowMs);
      if (list.length === 0) {
        failures.delete(key);
        return { allowed: true, retryAfterSec: 0 };
      }
      failures.set(key, list);
      if (list.length >= maxFailures) {
        const retryAfterMs = Math.max(1000, windowMs - (now - list[0]));
        return { allowed: false, retryAfterSec: Math.ceil(retryAfterMs / 1000) };
      }
      return { allowed: true, retryAfterSec: 0 };
    },
    recordFailure(clientKey: string, now = Date.now()): void {
      prune(now);
      const key = clientKey || 'unknown';
      const list = (failures.get(key) || []).filter((ts) => now - ts < windowMs);
      list.push(now);
      failures.set(key, list);
    },
    reset(clientKey: string): void {
      failures.delete(clientKey || 'unknown');
    },
  };
}
