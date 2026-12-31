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

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCdpClient, launchHeadlessChrome } from './lib/headlessChrome.mjs';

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

async function main() {
  if (!fs.existsSync(path.join(STATIC_DIR, 'index.html'))) {
    throw new Error('client/dist-static/index.html missing. Run `npm run build:static` first.');
  }
  const { server, port, failed404s } = await startSubpathServer();
  let browser = null;

  try {
    browser = await launchHeadlessChrome({ prefix: 'vyutpatti-static-e2e-' });
    const cdp = await createCdpClient(browser.wsUrl);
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
        hasWorkspaces: document.body.innerText.includes('工作台') || document.body.innerText.includes('Workspaces'),
        hasTools: document.body.innerText.includes('語文學工具') || document.body.innerText.includes('Philological Tools'),
        hasBuddhist: document.body.innerText.includes('佛教詞彙庫') || document.body.innerText.includes('Buddhist'),
      })`,
      returnByValue: true,
    });
    const st = JSON.parse(bodyCheck.result?.value || '{}');

    // Click through General Dict (+ 7-scholar phonology), Classics (+ vertical woodblock + tinbreaker), IME (+ Cangjie), Reader Demo, Converter & 11-Catalog tabs
    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="dict"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 1400));
    const dictCheck = await cdp.send('Runtime.evaluate', {
      expression: `JSON.stringify({
        hasHan: document.body.innerText.includes('韓小忙') || document.body.innerText.includes('Han Xiaomang'),
        hasSevenScholar: document.body.innerText.includes('七家擬音') || document.body.innerText.includes('7-Scholar'),
      })`,
      returnByValue: true,
    });
    const dictSt = JSON.parse(dictCheck.result?.value || '{}');

    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="classics"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 1200));
    const classicsCheck = await cdp.send('Runtime.evaluate', {
      expression: `JSON.stringify({
        hasLeilin: document.body.innerText.includes('類林') || document.body.innerText.includes('Leilin'),
        hasWoodblock: Boolean(document.querySelector('.ancient-folio, .ancient-col')),
        hasMachineBadge: document.body.innerText.includes('Machine') || document.body.innerText.includes('機器'),
        hasTinbreakerTab: Boolean(document.querySelector('[data-classics-shelf="tinbreaker"]')),
      })`,
      returnByValue: true,
    });
    const classicsSt = JSON.parse(classicsCheck.result?.value || '{}');

    await cdp.send('Runtime.evaluate', {
      expression: `document.querySelector('[data-static-tab="ime"]')?.click();`,
    });
    await new Promise((r) => setTimeout(r, 1000));
    const imeCheck = await cdp.send('Runtime.evaluate', {
      expression: `document.body.innerText.includes('倉頡') || document.body.innerText.includes('Cangjie')`,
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
    await new Promise((r) => setTimeout(r, 1500));
    const catCheck = await cdp.send('Runtime.evaluate', {
      expression: `JSON.stringify({
        hasTk106: document.body.innerText.includes('ТК106') || document.body.innerText.includes('TK106'),
        has28k: document.body.innerText.includes('28,045'),
      })`,
      returnByValue: true,
    });
    const catSt = JSON.parse(catCheck.result?.value || '{}');
    cdp.close();

    if (
      !st.hasTitle ||
      !st.hasWorkspaces ||
      !st.hasTools ||
      !st.hasBuddhist ||
      st.textLen < 200 ||
      !dictSt.hasHan ||
      !dictSt.hasSevenScholar ||
      !classicsSt.hasLeilin ||
      !classicsSt.hasWoodblock ||
      !classicsSt.hasMachineBadge ||
      !classicsSt.hasTinbreakerTab ||
      !imeCheck.result?.value ||
      !readerCheck.result?.value ||
      !catSt.hasTk106 ||
      !catSt.has28k
    ) {
      throw new Error(
        `Static React workbench failed to hydrate under ${MOUNT_PREFIX}: ${JSON.stringify({
          ...st,
          dictSt,
          classicsSt,
          imeOk: imeCheck.result?.value,
          readerOk: readerCheck.result?.value,
          catSt,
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
    server.close();
    if (browser) await browser.cleanup();
  }
}

main().catch((err) => {
  console.error('❌ Static subpath E2E failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
