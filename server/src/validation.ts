import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
  type Router,
} from 'express';

/**
 * Routes that legitimately accept large (>2 MB) JSON payloads (full-text imports,
 * manuscript collation batches, bridge paste payloads, style-guide imports, or
 * grammar/corpus bulk saves). All other endpoints are capped at `DEFAULT_JSON_LIMIT`.
 */
export const DEFAULT_JSON_LIMIT = '2mb';
export const LARGE_JSON_LIMIT = '25mb';

export const LARGE_JSON_PATH_PREFIXES = [
  '/api/import/',
  '/api/documents',
  '/api/ancient-books',
  '/api/collation/',
  '/api/bridge/tasks/',
  '/api/grammar-kb',
  '/api/corpus/',
  '/api/style-guide',
  '/api/tangut-converter/',
] as const;

export function isLargeJsonPath(reqPath: string): boolean {
  const p = String(reqPath || '');
  return LARGE_JSON_PATH_PREFIXES.some((prefix) => p === prefix || p.startsWith(prefix));
}

export function createTieredJsonBodyParser(opts?: {
  defaultLimit?: string;
  largeLimit?: string;
}): RequestHandler {
  const defaultParser = express.json({ limit: opts?.defaultLimit || DEFAULT_JSON_LIMIT });
  const largeParser = express.json({ limit: opts?.largeLimit || LARGE_JSON_LIMIT });
  return (req: Request, res: Response, next: NextFunction) => {
    const parser = isLargeJsonPath(req.path || req.originalUrl || '') ? largeParser : defaultParser;
    parser(req, res, next);
  };
}

export class ValidationError extends Error {
  readonly status = 400;
  readonly field: string;

  constructor(field: string, message: string) {
    super(message);
    this.name = 'ValidationError';
    this.field = field;
  }
}

export function isValidationError(err: unknown): err is ValidationError {
  return err instanceof ValidationError;
}

export function respondValidationError(res: Response, err: unknown): boolean {
  if (!isValidationError(err)) return false;
  res.status(err.status).json({ error: err.message, field: err.field });
  return true;
}

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('body', '請求主體必須為 JSON 物件 (Expected JSON object body).');
  }
  return body as Record<string, unknown>;
}

export function requireString(
  body: unknown,
  field: string,
  opts?: { maxLength?: number; trim?: boolean; message?: string },
): string {
  const rec = asRecord(body);
  const raw = rec[field];
  if (typeof raw !== 'string') {
    throw new ValidationError(field, opts?.message || `欄位 ${field} 必須為字串。`);
  }
  const value = opts?.trim === false ? raw : raw.trim();
  if (!value) {
    throw new ValidationError(field, opts?.message || `欄位 ${field} 不可為空。`);
  }
  if (opts?.maxLength && value.length > opts.maxLength) {
    throw new ValidationError(field, `欄位 ${field} 長度不可超過 ${opts.maxLength} 字元。`);
  }
  return value;
}

export function optionalString(
  body: unknown,
  field: string,
  opts?: { maxLength?: number; trim?: boolean },
): string | undefined {
  const rec = asRecord(body);
  const raw = rec[field];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string') {
    throw new ValidationError(field, `欄位 ${field} 必須為字串。`);
  }
  const value = opts?.trim === false ? raw : raw.trim();
  if (opts?.maxLength && value.length > opts.maxLength) {
    throw new ValidationError(field, `欄位 ${field} 長度不可超過 ${opts.maxLength} 字元。`);
  }
  return value;
}

export function optionalEnum<const T extends readonly string[]>(
  body: unknown,
  field: string,
  allowed: T,
): T[number] | undefined {
  const rec = asRecord(body);
  const raw = rec[field];
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string' || !allowed.includes(raw)) {
    throw new ValidationError(
      field,
      `欄位 ${field} 值無效，僅允許：${allowed.join(', ')}。`,
    );
  }
  return raw as T[number];
}

export function optionalNumber(
  body: unknown,
  field: string,
  opts?: { min?: number; max?: number },
): number | undefined {
  const rec = asRecord(body);
  const raw = rec[field];
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    throw new ValidationError(field, `欄位 ${field} 必須為有效數值。`);
  }
  if (opts?.min !== undefined && raw < opts.min) {
    throw new ValidationError(field, `欄位 ${field} 不可小於 ${opts.min}。`);
  }
  if (opts?.max !== undefined && raw > opts.max) {
    throw new ValidationError(field, `欄位 ${field} 不可大於 ${opts.max}。`);
  }
  return raw;
}

interface ExpressLayerLike {
  handle?: (...args: unknown[]) => unknown;
  route?: {
    stack?: Array<{ handle?: (...args: unknown[]) => unknown }>;
  };
}

/**
 * Wraps every route handler on an Express 4 Router so rejected promises in
 * `async (req, res)` handlers are always forwarded to `next(err)` instead of
 * triggering Node.js `UnhandledPromiseRejection`.
 */
export function wrapAsyncRouter(router: Router): Router {
  const stack = (router as unknown as { stack?: ExpressLayerLike[] }).stack;
  if (!Array.isArray(stack)) return router;
  for (const layer of stack) {
    const routeStack = layer.route?.stack;
    if (!Array.isArray(routeStack)) continue;
    for (const routeLayer of routeStack) {
      const fn = routeLayer.handle;
      if (typeof fn !== 'function' || fn.length >= 4) continue;
      routeLayer.handle = function wrappedAsyncHandler(req: unknown, res: unknown, next: unknown) {
        const nextFn = typeof next === 'function' ? (next as NextFunction) : undefined;
        try {
          const result = fn(req, res, next);
          if (result && typeof (result as Promise<unknown>).catch === 'function' && nextFn) {
            (result as Promise<unknown>).catch(nextFn);
          }
        } catch (err) {
          if (nextFn) nextFn(err);
          else throw err;
        }
      };
    }
  }
  return router;
}

interface HttpErrorLike {
  name?: string;
  type?: string;
  status?: number;
  statusCode?: number;
  code?: string;
  message?: string;
}

/**
 * 4-argument Express global JSON error middleware.
 * Ensures malformed JSON, oversized payloads, Multer upload errors, ValidationError,
 * and unexpected async rejections always return clean JSON instead of Express HTML stack traces.
 */
export function createExpressErrorHandler(): ErrorRequestHandler {
  return (err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (isValidationError(err)) {
      res.status(err.status).json({ error: err.message, field: err.field });
      return;
    }
    const e = (err && typeof err === 'object' ? err : {}) as HttpErrorLike;
    const status = e.status || e.statusCode;

    if (e.type === 'entity.too.large' || status === 413) {
      res.status(413).json({
        error: '請求主體超過上限，請縮小單次請求大小或改用檔案上傳。',
      });
      return;
    }
    if (e.type === 'entity.parse.failed' || (err instanceof SyntaxError && status === 400)) {
      res.status(400).json({ error: 'JSON 請求格式無效，請檢查請求內容。' });
      return;
    }
    if (e.name === 'MulterError') {
      res.status(400).json({
        error: e.code === 'LIMIT_FILE_SIZE' ? '上傳檔案超過大小上限。' : `檔案上傳錯誤：${e.message || e.code || 'invalid upload'}`,
      });
      return;
    }

    const httpStatus = typeof status === 'number' && status >= 400 && status < 600 ? status : 500;
    if (httpStatus >= 500) {
      console.error('[Vyutpatti] Unhandled route error:', err instanceof Error ? err.message : err);
    }
    res.status(httpStatus).json({
      error:
        httpStatus >= 500
          ? '伺服器發生未預期錯誤，請稍後再試。'
          : e.message || '請求處理失敗。',
    });
  };
}
