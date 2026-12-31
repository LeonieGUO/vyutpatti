import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

let cachedXelatexBin: string | null | undefined;

export function findXelatexBinary(): string | null {
  if (cachedXelatexBin !== undefined) return cachedXelatexBin;
  const candidates = [
    process.env.XELATEX_BIN,
    '/Library/TeX/texbin/xelatex',
    '/usr/local/bin/xelatex',
    '/opt/homebrew/bin/xelatex',
    '/usr/bin/xelatex',
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      cachedXelatexBin = c;
      return c;
    }
  }
  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const candidate = path.join(dir, process.platform === 'win32' ? 'xelatex.exe' : 'xelatex');
    if (fs.existsSync(candidate)) {
      cachedXelatexBin = candidate;
      return candidate;
    }
  }
  cachedXelatexBin = null;
  return null;
}

export async function compileTexSourceToPdf(
  texSource: string,
  baseName = 'manuscript',
): Promise<{
  pdfBuffer: Buffer;
  pdfFilename: string;
  compileMs: number;
}> {
  const xelatexBin = findXelatexBinary();
  if (!xelatexBin) {
    const err = new Error(
      '本機未偵測到 XeLaTeX（TeX Live / MacTeX）。請下載 .tex 檔案後於 Overleaf 或本機 TeX 環境編譯。',
    );
    (err as Error & { code?: string }).code = 'XELATEX_NOT_FOUND';
    throw err;
  }
  const safeBase =
    (baseName || 'manuscript').replace(/\.tex$/i, '').replace(/[^a-zA-Z0-9._-]/g, '_') ||
    'manuscript';
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-xelatex-'));
  const texPath = path.join(tmpDir, `${safeBase}.tex`);
  const pdfPath = path.join(tmpDir, `${safeBase}.pdf`);
  const logPath = path.join(tmpDir, `${safeBase}.log`);
  const startedAt = Date.now();
  fs.writeFileSync(texPath, texSource, 'utf-8');

  try {
    const env = {
      ...process.env,
      PATH: `/Library/TeX/texbin:/usr/local/bin:/opt/homebrew/bin:${process.env.PATH || ''}`,
    };
    try {
      await execFileAsync(
        xelatexBin,
        ['-no-shell-escape', '-interaction=nonstopmode', '-halt-on-error', `${safeBase}.tex`],
        {
          cwd: tmpDir,
          env,
          timeout: 60_000,
          maxBuffer: 12 * 1024 * 1024,
        },
      );
    } catch (runErr) {
      let logTail = '';
      if (fs.existsSync(logPath)) {
        const fullLog = fs.readFileSync(logPath, 'utf-8');
        const errIdx = fullLog.indexOf('\n!');
        logTail = errIdx >= 0 ? fullLog.slice(errIdx, errIdx + 1200) : fullLog.slice(-1200);
      } else if (runErr && typeof runErr === 'object' && 'stdout' in runErr) {
        logTail = String((runErr as { stdout?: string }).stdout || '').slice(-1200);
      }
      const err = new Error(`XeLaTeX 編譯失敗${logTail ? `：\n${logTail.trim()}` : '。'}`, {
        cause: runErr,
      });
      (err as Error & { logTail?: string }).logTail = logTail.trim();
      throw err;
    }

    if (!fs.existsSync(pdfPath)) {
      throw new Error('XeLaTeX 未產生輸出 PDF 檔案。');
    }
    const pdfBuffer = fs.readFileSync(pdfPath);
    return {
      pdfBuffer,
      pdfFilename: `${safeBase}.pdf`,
      compileMs: Date.now() - startedAt,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  }
}
