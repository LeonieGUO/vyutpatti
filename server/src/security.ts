import type { CorsOptionsDelegate } from 'cors';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import * as dns from 'node:dns/promises';
import * as net from 'node:net';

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
  if (env.K_SERVICE?.trim()) return '0.0.0.0';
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
      let refererOrigin: string;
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
    if (env.K_SERVICE?.trim()) {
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
    if (env.K_SERVICE?.trim()) {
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
      const hasAdminHeader = String(req.headers['x-vyutpatti-admin'] || '').trim() === '1';
      const isMultipartAdminUpload = contentType.includes('multipart/form-data') && hasAdminHeader;
      if (!contentType.includes('application/json') && !isMultipartAdminUpload) {
        res.status(415).json({
          error: '系統管理端點僅接受 application/json（或附帶 X-Vyutpatti-Admin 標頭之檔案上傳）請求。',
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

/**
 * Checks whether an IPv4 or IPv6 address belongs to a loopback, private, link-local,
 * cloud-metadata, CGNAT, multicast, or unspecified range that must be blocked from SSRF fetches.
 */
export function isBlockedSsrfIp(rawIp: string): boolean {
  const clean = String(rawIp || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/%.+$/, '');
  if (!clean) return true;

  // Handle IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
  if (clean.startsWith('::ffff:')) {
    const mappedV4 = clean.slice(7);
    if (net.isIPv4(mappedV4)) {
      return isBlockedSsrfIp(mappedV4);
    }
  }

  if (net.isIPv4(clean)) {
    const parts = clean.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8 unspecified
    if (a === 10) return true; // 10.0.0.0/8 RFC1918 private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT / Tailscale
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918 private
    if (a === 192 && b === 168) return true; // RFC1918 Class-C private /16
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(clean)) {
    if (clean === '::' || clean === '::1') return true;
    const firstHextet = parseInt(clean.split(':')[0] || '0', 16);
    if (Number.isNaN(firstHextet)) return true;
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local (ULA)
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 multicast
    return false;
  }

  return true;
}

const BLOCKED_SSRF_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
]);

/**
 * Validates that a user-supplied URL is a public `http://` or `https://` target
 * and does not resolve to any loopback, LAN, link-local, or cloud metadata IP address.
 */
export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('請輸入有效的 http:// 或 https:// 文章網址。');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('僅支援抓取 http:// 或 https:// 公開網頁網址。');
  }
  if (parsed.username || parsed.password) {
    throw new Error('不允許包含帳密憑證的網址。');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !hostname ||
    BLOCKED_SSRF_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    throw new Error('基於安全防護（SSRF），不允許抓取本機或內網主機網址。');
  }

  if (net.isIP(hostname)) {
    if (isBlockedSsrfIp(hostname)) {
      throw new Error('基於安全防護（SSRF），不允許抓取私有網路、回環或雲端中繼資料 IP。');
    }
    return parsed;
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error(`無法解析目標網域：${hostname}`);
  }
  if (!records || records.length === 0) {
    throw new Error(`無法解析目標網域：${hostname}`);
  }
  for (const rec of records) {
    if (isBlockedSsrfIp(rec.address)) {
      throw new Error('基於安全防護（SSRF），目標網域解析至私有或受保護之內網位址，已拒絕存取。');
    }
  }

  return parsed;
}

/**
 * Fetches an external HTML/text document safely with SSRF validation on every redirect hop,
 * strict timeout, and maximum byte cap.
 */
export async function safeFetchExternalHtml(
  rawUrl: string,
  opts?: { maxRedirects?: number; timeoutMs?: number; maxBytes?: number },
): Promise<{ finalUrl: string; status: number; text: string }> {
  const maxRedirects = opts?.maxRedirects ?? 5;
  const timeoutMs = opts?.timeoutMs ?? 15_000;
  const maxBytes = opts?.maxBytes ?? 5 * 1024 * 1024;

  let currentUrl = (await assertSafeExternalUrl(rawUrl)).toString();

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const response = await fetch(currentUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.status >= 300 && response.status < 400) {
      const loc = response.headers.get('location');
      if (!loc) {
        throw new Error(`目標網頁回傳無效重導向（HTTP ${response.status}）。`);
      }
      if (hop === maxRedirects) {
        throw new Error('目標網頁重導向次數過多，已中止抓取。');
      }
      const nextUrl = new URL(loc, currentUrl).toString();
      currentUrl = (await assertSafeExternalUrl(nextUrl)).toString();
      continue;
    }

    if (!response.ok) {
      return { finalUrl: currentUrl, status: response.status, text: '' };
    }

    const contentLength = Number(response.headers.get('content-length') || '0');
    if (contentLength > maxBytes) {
      throw new Error('目標網頁內容過大（超過 5 MB 上限），已中止抓取。');
    }

    const buf = new Uint8Array(await response.arrayBuffer());
    if (buf.byteLength > maxBytes) {
      throw new Error('目標網頁內容過大（超過 5 MB 上限），已中止抓取。');
    }

    return {
      finalUrl: currentUrl,
      status: response.status,
      text: new TextDecoder('utf-8').decode(buf),
    };
  }

  throw new Error('目標網頁重導向次數過多，已中止抓取。');
}

export const DEFAULT_CSP_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
  "form-action 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' http://127.0.0.1:* http://localhost:* https:",
].join('; ');

/**
 * Attaches defensive HTTP response headers (including CSP) to every Express response.
 */
export function createSecurityHeadersMiddleware(): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=()');
    res.setHeader('Content-Security-Policy', DEFAULT_CSP_POLICY);
    if (req.path.startsWith('/api/')) {
      res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    }
    next();
  };
}

/**
 * Sliding-window per-IP Express rate limiter for resource-intensive routes
 * (URL fetching, XeLaTeX PDF compilation, etc.).
 */
export function createSlidingWindowRateLimiter(opts: {
  windowMs: number;
  maxRequests: number;
  errorMessage?: string;
}): RequestHandler {
  const hits = new Map<string, number[]>();
  const windowMs = Math.max(1000, opts.windowMs);
  const maxRequests = Math.max(1, opts.maxRequests);
  const errorMessage = opts.errorMessage || '請求過於頻繁，請稍後再試。';

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const key = String(req.socket?.remoteAddress || req.ip || 'unknown');
    const prev = (hits.get(key) || []).filter((ts) => ts > cutoff);

    if (prev.length >= maxRequests) {
      const oldest = prev[0] || now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: errorMessage });
      return;
    }

    prev.push(now);
    hits.set(key, prev);

    // Opportunistic cleanup to keep memory bounded
    if (hits.size > 512) {
      for (const [k, arr] of hits.entries()) {
        if (arr.length === 0 || arr[arr.length - 1] <= cutoff) {
          hits.delete(k);
        }
      }
    }

    next();
  };
}

export interface StructuredRequestLogEntry {
  ts: string;
  level: 'info' | 'warn' | 'error';
  method: string;
  path: string;
  status: number;
  durationMs: number;
}

/**
 * Lightweight structured JSON logger for API requests.
 * Logs slow requests (`>= slowThresholdMs`) and `4xx`/`5xx` responses (or all API
 * requests when `logAll` / `VYUTPATTI_LOG_ALL_REQUESTS=1` is set) without ever
 * logging request bodies, query secrets, headers, or cookies.
 */
export function createStructuredRequestLogger(opts?: {
  slowThresholdMs?: number;
  logAll?: boolean;
  sink?: (entry: StructuredRequestLogEntry) => void;
}): RequestHandler {
  const slowThresholdMs = opts?.slowThresholdMs ?? 500;
  const logAll = opts?.logAll ?? process.env.VYUTPATTI_LOG_ALL_REQUESTS === '1';
  const sink =
    opts?.sink ||
    ((entry: StructuredRequestLogEntry) => {
      const line = JSON.stringify(entry);
      if (entry.level === 'error') console.error(line);
      else if (entry.level === 'warn') console.warn(line);
      else console.log(line);
    });

  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/') || req.path === '/api/events') {
      next();
      return;
    }
    const startMs = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - startMs;
      const status = res.statusCode;
      if (!logAll && status < 400 && durationMs < slowThresholdMs) return;
      const level: StructuredRequestLogEntry['level'] =
        status >= 500 ? 'error' : status >= 400 || durationMs >= slowThresholdMs ? 'warn' : 'info';
      sink({
        ts: new Date().toISOString(),
        level,
        method: req.method,
        path: req.path,
        status,
        durationMs,
      });
    });
    next();
  };
}
