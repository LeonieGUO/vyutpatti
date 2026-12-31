import * as crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const COOKIE_NAME = 'vyutpatti_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

export function isAuthEnabled(): boolean {
  return Boolean(process.env.VYUTPATTI_ACCESS_PASSWORD?.trim());
}

function getSigningSecret(): string {
  const pwd = process.env.VYUTPATTI_ACCESS_PASSWORD?.trim() || '';
  const explicit = process.env.VYUTPATTI_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  return crypto.createHash('sha256').update(`vyutpatti-hmac-v1:${pwd}`).digest('hex');
}

function signToken(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken(): string {
  const payload = JSON.stringify({
    v: 1,
    exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
    nonce: crypto.randomBytes(12).toString('base64url'),
  });
  const b64 = Buffer.from(payload, 'utf-8').toString('base64url');
  return `${b64}.${signToken(b64)}`;
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

export function isRequestAuthenticated(req: Request): boolean {
  if (!isAuthEnabled()) return true;
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [b64, sig] = parts;
  const expected = signToken(b64);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf-8')) as { exp?: number };
    return typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function verifyPassword(candidate: string): boolean {
  const expected = process.env.VYUTPATTI_ACCESS_PASSWORD?.trim() || '';
  if (!expected) return true;
  const a = crypto.createHash('sha256').update(candidate).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response, req?: Request): void {
  const isHttps = Boolean(req && (req.secure || req.headers['x-forwarded-proto'] === 'https'));
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

/**
 * Resolves the client IP key for login rate limiting.
 * On Cloud Run (behind Google Front End), GFE appends the real client IP to the
 * end of X-Forwarded-For; taking the rightmost entry prevents spoofed leftmost
 * headers from bypassing per-IP brute-force throttling.
 */
export function resolveClientIpForRateLimit(
  req: Pick<Request, 'headers' | 'socket'>,
  isCloudRun: boolean,
): string {
  if (!isCloudRun) {
    return String(req.socket?.remoteAddress || 'local');
  }
  const raw = req.headers?.['x-forwarded-for'];
  const headerVal = Array.isArray(raw) ? raw.join(',') : String(raw || '');
  const parts = headerVal
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (parts.length > 0) {
    return parts[parts.length - 1];
  }
  return String(req.socket?.remoteAddress || 'cloud');
}

export function authGuardMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!isAuthEnabled()) {
    next();
    return;
  }
  if (
    req.path === '/api/health' ||
    req.path === '/api/auth/status' ||
    req.path === '/api/auth/login' ||
    req.path === '/api/auth/logout'
  ) {
    next();
    return;
  }
  if (req.path.startsWith('/api/') && !isRequestAuthenticated(req)) {
    res.status(401).json({ error: '請先輸入存取密碼登入 Vyutpatti 雲端書庫。', authRequired: true });
    return;
  }
  next();
}
