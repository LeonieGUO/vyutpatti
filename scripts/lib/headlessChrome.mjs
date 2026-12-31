import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }

  for (const cmd of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try {
      const resolved = execFileSync('which', [cmd], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
      if (resolved && fs.existsSync(resolved)) return resolved;
    } catch {
      // continue
    }
  }

  throw new Error('Could not locate Chrome/Chromium binary. Set CHROME_PATH to run headless browser checks.');
}

export function removeDirSafe(dirPath) {
  if (!dirPath) return;
  try {
    fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
  } catch {
    // Ignore transient OS profile-flush races on temp directories
  }
}

export function stopProcessGracefully(proc, termTimeoutMs = 1500, killTimeoutMs = 1500) {
  if (!proc || proc.exitCode !== null || proc.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(termTimer);
      clearTimeout(killTimer);
      resolve();
    };

    proc.once('exit', finish);
    proc.once('close', finish);

    try {
      proc.kill('SIGTERM');
    } catch {
      finish();
      return;
    }

    const killTimer = setTimeout(() => {
      finish();
    }, termTimeoutMs + killTimeoutMs);

    const termTimer = setTimeout(() => {
      if (proc.exitCode === null && proc.signalCode === null) {
        try {
          proc.kill('SIGKILL');
        } catch {
          finish();
        }
      }
    }, termTimeoutMs);
  });
}

function readDevToolsActivePort(userDataDir) {
  try {
    const raw = fs.readFileSync(path.join(userDataDir, 'DevToolsActivePort'), 'utf8').trim();
    const firstLine = raw.split(/\r?\n/)[0]?.trim();
    const port = Number(firstLine);
    return Number.isInteger(port) && port > 0 ? port : 0;
  } catch {
    return 0;
  }
}

async function launchChromeOnce(chromeBin, prefix, timeoutMs) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const proc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-sync',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  let stderrBuf = '';
  let debugPort = 0;

  proc.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString('utf8');
    if (stderrBuf.length > 8192) stderrBuf = stderrBuf.slice(-8192);
    if (!debugPort) {
      const m = stderrBuf.match(/DevTools listening on ws:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):(\d+)\//i);
      if (m) debugPort = Number(m[1]);
    }
  });

  const cleanup = async () => {
    await stopProcessGracefully(proc);
    removeDirSafe(userDataDir);
  };

  try {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (proc.exitCode !== null || proc.signalCode !== null) {
        throw new Error(
          `Chrome exited prematurely (code=${proc.exitCode}, signal=${proc.signalCode}). stderr:\n${stderrBuf.trim()}`,
        );
      }

      if (!debugPort) {
        debugPort = readDevToolsActivePort(userDataDir);
      }

      if (debugPort > 0) {
        try {
          const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`, {
            signal: AbortSignal.timeout(3000),
          });
          if (res.ok) {
            const targets = await res.json();
            const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
            if (page) {
              return { proc, port: debugPort, wsUrl: page.webSocketDebuggerUrl, userDataDir, cleanup };
            }
          }
        } catch {
          // DevTools HTTP endpoint still warming up
        }
      }

      await new Promise((r) => setTimeout(r, 150));
    }

    throw new Error(
      `Timed out after ${timeoutMs}ms waiting for Chrome DevTools (port=${debugPort || 'unassigned'}). stderr:\n${stderrBuf.trim()}`,
    );
  } catch (err) {
    await cleanup();
    throw err;
  }
}

export async function launchHeadlessChrome({
  prefix = 'vyutpatti-chrome-',
  timeoutMs = 30000,
  maxAttempts = 2,
} = {}) {
  const chromeBin = findChromeBinary();
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await launchChromeOnce(chromeBin, prefix, timeoutMs);
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts) {
        console.warn(`⚠️ Headless Chrome launch attempt ${attempt}/${maxAttempts} failed (${err.message}); retrying...`);
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  throw lastErr;
}

export function createCdpClient(wsUrl, connectTimeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    let opened = false;
    const pending = new Map();
    const listeners = new Map();

    const timer = setTimeout(() => {
      if (!opened) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        reject(new Error(`Timed out after ${connectTimeoutMs}ms connecting to CDP WebSocket`));
      }
    }, connectTimeoutMs);

    ws.addEventListener('open', () => {
      opened = true;
      clearTimeout(timer);
      const client = {
        send(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        on(method, fn) {
          if (!listeners.has(method)) listeners.set(method, []);
          listeners.get(method).push(fn);
        },
        async evaluate(expression) {
          const res = await client.send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true,
          });
          if (res.exceptionDetails) {
            throw new Error(`Page evaluation failed: ${res.exceptionDetails.text}`);
          }
          return res.result ? res.result.value : undefined;
        },
        close() {
          try {
            ws.close();
          } catch {
            // ignore
          }
        },
      };
      resolve(client);
    });

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(`CDP error ${msg.error.code ?? ''}: ${msg.error.message || 'CDP error'}`));
        else res(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
      }
    });

    ws.addEventListener('error', (err) => {
      if (!opened) {
        clearTimeout(timer);
        reject(err);
      }
    });
  });
}
