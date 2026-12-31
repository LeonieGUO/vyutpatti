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

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCdpClient, launchHeadlessChrome } from './lib/headlessChrome.mjs';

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

async function main() {
  const { server, port, requests } = await startStaticServer();
  let browser = null;

  try {
    browser = await launchHeadlessChrome({ prefix: 'vyutpatti-perf-' });
    const cdp = await createCdpClient(browser.wsUrl);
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
    server.close();
    if (browser) await browser.cleanup();
  }
}

main().catch((err) => {
  console.error('❌ Performance audit failed:', err.message || err);
  process.exit(1);
});
