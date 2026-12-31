#!/usr/bin/env node
/**
 * Zero-dependency headless Chrome (CDP) E2E smoke test for Vyutpatti's
 * pure-static React workbench (`client/dist-static/`, built with `VITE_STATIC_MODE=1`)
 * mounted under a GitHub Pages-style subpath (`/vyutpatti/`).
 *
 * Verifies:
 *   1. Subpath mounting at `/vyutpatti/` serves every JS/CSS/font/webdata asset with 0 HTTP 404s.
 *   2. Zero uncaught JS exceptions and zero `console.error`.
 *   3. Interactive static tabs (Buddhist Lexicon & Verbinator) hydrate real JSON data cleanly.
 */

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const STATIC_DIR = path.join(REPO_ROOT, 'client', 'dist-static');
const MOUNT_PREFIX = '/vyutpatti/';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
};

function findChromeBinary() {
  const envBin = process.env.CHROME_PATH || process.env.PUPPETEER_EXECUTABLE_PATH;
  const candidates = [
    envBin,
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
  for (const cmd of ['google-chrome', 'chromium', 'chromium-browser']) {
    try {
      const resolved = execFileSync('which', [cmd], { encoding: 'utf8' }).trim();
      if (resolved && fs.existsSync(resolved)) return resolved;
    } catch {
      // ignore
    }
  }
  throw new Error('Could not find Chrome/Chromium binary.');
}

function startSubpathServer() {
  const failed404s = [];
  const server = http.createServer((req, res) => {
    const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
    if (!cleanPath.startsWith(MOUNT_PREFIX)) {
      if (cleanPath !== '/favicon.ico') {
        failed404s.push(cleanPath);
      }
      res.writeHead(404);
      res.end(`Not under ${MOUNT_PREFIX}: ${cleanPath}`);
      return;
    }
    const rel = cleanPath.slice(MOUNT_PREFIX.length) || 'index.html';
    const filePath = path.resolve(STATIC_DIR, rel);
    if (!filePath.startsWith(STATIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      failed404s.push(cleanPath);
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(fs.readFileSync(filePath));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port, failed404s });
    });
  });
}

async function waitForWs(port) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools');
}

function createCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();
    const listeners = new Map();
    ws.addEventListener('open', () => {
      resolve({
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
        close() {
          try { ws.close(); } catch { /* ignore */ }
        },
      });
    });
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || 'CDP error'));
        else res(msg.result);
      } else if (msg.method && listeners.has(msg.method)) {
        for (const fn of listeners.get(msg.method)) fn(msg.params);
      }
    });
    ws.addEventListener('error', reject);
  });
}

async function main() {
  if (!fs.existsSync(path.join(STATIC_DIR, 'index.html'))) {
    throw new Error('client/dist-static/index.html missing. Run `npm run build:static` first.');
  }
  const chromeBin = findChromeBinary();
  const { server, port, failed404s } = await startSubpathServer();
  const debugPort = 19555 + Math.floor(Math.random() * 500);
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-static-e2e-'));
  const chrome = spawn(
    chromeBin,
    ['--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${ud}`, 'about:blank'],
    { stdio: 'ignore' },
  );

  try {
    const cdp = await createCdp(await waitForWs(debugPort));
    const consoleErrors = [];
    const exceptions = [];
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        consoleErrors.push((p.args || []).map((a) => a.value || a.description || '').join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      exceptions.push(p.exceptionDetails?.text || 'Uncaught exception');
    });

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}${MOUNT_PREFIX}` });
    await new Promise((r) => setTimeout(r, 2200));

    const bodyCheck = await cdp.send('Runtime.evaluate', {
      expression: `JSON.stringify({
        textLen: document.body.innerText.length,
        hasTitle: document.body.innerText.includes('Vyutpatti'),
        hasBuddhist: document.body.innerText.includes('佛教詞彙庫') || document.body.innerText.includes('Buddhist'),
      })`,
      returnByValue: true,
    });
    const st = JSON.parse(bodyCheck.result?.value || '{}');

    // Click through General Dict, Classics, Reader Demo, Converter & Catalog tabs to verify subpath JSON fetching
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="dict"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 1200));
    const dictCheck = await cdp.send('Runtime.evaluate', {
      expression: `document.body.innerText.includes('韓小忙') || document.body.innerText.includes('Han Xiaomang')`,
      returnByValue: true,
    });
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="classics"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 900));
    const classicsCheck = await cdp.send('Runtime.evaluate', {
      expression: `document.body.innerText.includes('碎金') || document.body.innerText.includes('Suijin')`,
      returnByValue: true,
    });
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="reader"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 900));
    const readerCheck = await cdp.send('Runtime.evaluate', {
      expression: `document.body.innerText.includes('Atiśa') || document.body.innerText.includes('2025')`,
      returnByValue: true,
    });
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="converter"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 900));
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="catalog"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 1100));
    const catCheck = await cdp.send('Runtime.evaluate', {
      expression: `document.body.innerText.includes('ТК106') || document.body.innerText.includes('TK106')`,
      returnByValue: true,
    });
    cdp.close();

    if (
      !st.hasTitle ||
      !st.hasBuddhist ||
      st.textLen < 200 ||
      !dictCheck.result?.value ||
      !classicsCheck.result?.value ||
      !readerCheck.result?.value ||
      !catCheck.result?.value
    ) {
      throw new Error(
        `Static React workbench failed to hydrate under ${MOUNT_PREFIX}: ${JSON.stringify({
          ...st,
          dictOk: dictCheck.result?.value,
          classicsOk: classicsCheck.result?.value,
          readerOk: readerCheck.result?.value,
          catalogOk: catCheck.result?.value,
        })}`,
      );
    }
    if (failed404s.length > 0) {
      throw new Error(`Subpath 404s detected (likely root-anchored /webdata or /fonts URLs): ${failed404s.join(', ')}`);
    }
    if (exceptions.length > 0 || consoleErrors.length > 0) {
      throw new Error(`Runtime errors: ${JSON.stringify({ exceptions, consoleErrors })}`);
    }

    console.log(`✅ Static React subpath E2E passed at http://127.0.0.1:${port}${MOUNT_PREFIX} (0 404s, 0 console errors, ${st.textLen} chars rendered)`);
  } finally {
    chrome.kill('SIGKILL');
    server.close();
    try {
      fs.rmSync(ud, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 });
    } catch {
      // ignore macOS Chrome profile flush race
    }
  }
}

main().catch((err) => {
  console.error('❌ Static subpath E2E failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
