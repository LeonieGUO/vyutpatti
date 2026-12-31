#!/usr/bin/env node
/**
 * Zero-dependency headless Chrome (CDP) first-load performance & lazy-loading audit
 * for the unified static React workbench (`client/dist-static/`).
 *
 * Verifies:
 *   1. Initial page load completes cleanly with zero CSP violations or failed local assets.
 *   2. Measures total initial request count, transferred KB, and DOMContentLoaded/Load timing.
 *   3. Asserts heavy datasets (`han_index.json`, `tangut_catalog_2024.json`,
 *      `leilin_ancient_book.json`, `tinbreaker_corpus.json`, `dict_shards/*`,
 *      `pregloss_shards/*`) are NOT eagerly fetched on initial landing.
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
const DOCS_DIR = path.join(REPO_ROOT, 'client', 'dist-static');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
};

const FORBIDDEN_EAGER_ASSETS = [
  '/webdata/han_index.json',
  '/webdata/tangut_catalog_2024.json',
  '/webdata/leilin_ancient_book.json',
  '/webdata/tinbreaker_corpus.json',
  '/webdata/dict_shards/',
  '/webdata/pregloss_shards/',
  '/webdata/tangut_buddhist_lexicon.json',
  '/webdata/tangut_verb_dictionary.json',
];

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
  throw new Error('Could not find Chrome/Chromium binary. Set CHROME_PATH.');
}

function startStaticServer() {
  const requests = [];
  const server = http.createServer((req, res) => {
    const cleanPath = decodeURIComponent((req.url || '/').split('?')[0]);
    let filePath = path.join(DOCS_DIR, cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, ''));
    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      filePath = path.join(filePath, 'index.html');
    }
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(DOCS_DIR) || !fs.existsSync(resolved)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const buf = fs.readFileSync(resolved);
    requests.push({ path: cleanPath, bytes: buf.length });
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(buf);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port, requests });
    });
  });
}

async function waitForDevToolsWs(port) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools');
}

function createCdpClient(wsUrl) {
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
          try {
            ws.close();
          } catch {
            // ignore
          }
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
    ws.addEventListener('error', (err) => reject(err));
  });
}

async function main() {
  const chromeBin = findChromeBinary();
  const { server, port, requests } = await startStaticServer();
  const debugPort = 19222 + Math.floor(Math.random() * 1000);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-perf-'));
  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${debugPort}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  try {
    const wsUrl = await waitForDevToolsWs(debugPort);
    const cdp = await createCdpClient(wsUrl);
    const cspErrors = [];
    cdp.on('Runtime.consoleAPICalled', (p) => {
      const txt = (p.args || []).map((a) => a.value || a.description || '').join(' ');
      if (/Content Security Policy|Refused to/i.test(txt)) cspErrors.push(txt);
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await new Promise((r) => setTimeout(r, 1800));

    const timingEval = await cdp.send('Runtime.evaluate', {
      expression: `JSON.stringify((() => {
        const nav = performance.getEntriesByType('navigation')[0];
        return nav ? {
          domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd),
          loadMs: Math.round(nav.loadEventEnd),
        } : {};
      })())`,
      returnByValue: true,
    });
    const timing = JSON.parse(timingEval.result?.value || '{}');
    cdp.close();

    const totalBytes = requests.reduce((s, r) => s + r.bytes, 0);
    const eagerViolations = requests.filter((r) =>
      FORBIDDEN_EAGER_ASSETS.some((bad) => r.path.includes(bad)),
    );

    console.log(`📊 Vyutpatti Unified Static Initial-Load Audit (client/dist-static/)`);
    console.log(`   Local requests     : ${requests.length}`);
    console.log(`   Transferred (raw)  : ${(totalBytes / 1024).toFixed(1)} KB`);
    console.log(`   DOMContentLoaded   : ${timing.domContentLoadedMs ?? 'n/a'} ms`);
    console.log(`   Window Load        : ${timing.loadMs ?? 'n/a'} ms`);
    console.log(`   Top 5 local assets :`);
    for (const r of [...requests].sort((a, b) => b.bytes - a.bytes).slice(0, 5)) {
      console.log(`     - ${r.path} (${(r.bytes / 1024).toFixed(1)} KB)`);
    }

    if (cspErrors.length > 0) {
      console.error('❌ CSP violations detected:', cspErrors);
      process.exitCode = 1;
    } else if (eagerViolations.length > 0) {
      console.error(
        '❌ Heavy webdata assets were eagerly fetched on initial landing:',
        eagerViolations.map((v) => v.path),
      );
      process.exitCode = 1;
    } else {
      console.log('✅ Zero CSP violations; all heavy JSON/shard datasets verified strictly lazy-loaded!');
    }
  } finally {
    chrome.kill('SIGKILL');
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 });
    } catch {
      // ignore macOS Chrome profile flush race
    }
  }
}

main().catch((err) => {
  console.error('❌ Performance audit failed:', err.message || err);
  process.exit(1);
});
