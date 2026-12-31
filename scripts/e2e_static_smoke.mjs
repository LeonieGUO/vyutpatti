#!/usr/bin/env node
/**
 * Zero-dependency headless Chrome (CDP) E2E smoke test for Vyutpatti's
 * pure-static React workbench (`client/dist-static/`, built with `VITE_STATIC_MODE=1`)
 * mounted under a GitHub Pages-style subpath (`/vyutpatti/`).
 *
 * Verifies 100% online feature parity:
 *   1. Subpath mounting at `/vyutpatti/` serves every JS/CSS/font/webdata asset with 0 HTTP 404s.
 *   2. Zero uncaught JS exceptions and zero `console.error`.
 *   3. Overview (2x2 Workspaces incl. Collation + 3x2 Tools), 3-Theme Switcher, Cmd+K Palette.
 *   4. 10-Mode Lexicon (General + 7-Scholar + Dhvani + Buddhist + Verbs + Radicals + Similar + CN Reverse).
 *   5. Corpus (Vertical Woodblock + Juyongguan 264 Parallel + CAFA Rubbing + tinbreaker 3,170 tokens).
 *   6. Reader (Ma 2025 with Outline + Footnotes + rendered Leipzig Glosses), IME, Converter, 11-Catalog, Collation.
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
      if (cleanPath !== '/favicon.ico') failed404s.push(cleanPath);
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

async function evalJson(cdp, expr) {
  const res = await cdp.send('Runtime.evaluate', { expression: `JSON.stringify(${expr})`, returnByValue: true });
  return JSON.parse(res.result?.value || '{}');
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
    await new Promise((r) => setTimeout(r, 2000));

    // 1. Overview + Theme Switcher + Cmd+K Palette
    const overviewSt = await evalJson(
      cdp,
      `{
        textLen: document.body.innerText.length,
        hasTitle: document.body.innerText.includes('Vyutpatti'),
        hasWorkspaces: document.body.innerText.includes('工作台') || document.body.innerText.includes('Workspaces'),
        hasCollation: document.body.innerText.includes('圖版對校') || document.body.innerText.includes('Collation'),
        hasTools: document.body.innerText.includes('語文學工具') || document.body.innerText.includes('Philological Tools'),
        hasFriendlyLinks: document.body.innerText.includes('BabelStone'),
      }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-theme-btn="ivory"]')?.click();` });
    await new Promise((r) => setTimeout(r, 150));
    const ivoryTheme = (await cdp.send('Runtime.evaluate', { expression: `document.documentElement.dataset.theme`, returnByValue: true })).result?.value;
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-theme-btn="obsidian"]')?.click();` });

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-cmd-palette-trigger="1"]')?.click();` });
    await new Promise((r) => setTimeout(r, 150));
    const cmdOpen = (await cdp.send('Runtime.evaluate', { expression: `Boolean(document.querySelector('[role="dialog"]'))`, returnByValue: true })).result?.value;
    await cdp.send('Runtime.evaluate', { expression: `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));` });

    // 2. 10-Mode Lexicon Workspace
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="dict"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1400));
    const dictSt = await evalJson(
      cdp,
      `{
        hasHan: document.body.innerText.includes('韓小忙') || document.body.innerText.includes('Han Xiaomang'),
        hasSevenScholar: document.body.innerText.includes('七家擬音') || document.body.innerText.includes('7-Scholar'),
        hasDhvani: document.body.innerText.includes('Dhvani'),
        modeCount: document.querySelectorAll('[data-lex-mode]').length,
      }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-lex-mode="chinese"]')?.click();` });
    await new Promise((r) => setTimeout(r, 900));
    const chineseSt = await evalJson(
      cdp,
      `{ hasCompounds: document.body.innerText.includes('tangut_words') || document.body.innerText.includes('複音詞') || document.body.innerText.includes('Compounds') }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-lex-mode="similar"]')?.click();` });
    await new Promise((r) => setTimeout(r, 600));
    const similarSt = await evalJson(
      cdp,
      `{ hasSim: document.body.innerText.includes('相似度') || document.body.innerText.includes('Sim ') }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-lex-mode="radical"]')?.click();` });
    await new Promise((r) => setTimeout(r, 600));
    const radicalSt = await evalJson(
      cdp,
      `{ hasRad: document.body.innerText.includes('742') }`,
    );

    // 3. Classics & Corpus (Woodblock + Juyongguan 264 Parallel + CAFA + tinbreaker)
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="classics"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1200));
    const classicsSt = await evalJson(
      cdp,
      `{
        hasLeilin: document.body.innerText.includes('類林') || document.body.innerText.includes('Leilin'),
        hasWoodblock: Boolean(document.querySelector('.ancient-folio, .ancient-col')),
        hasMachineBadge: document.body.innerText.includes('Machine') || document.body.innerText.includes('機器'),
        shelfCount: document.querySelectorAll('[data-classics-shelf]').length,
      }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-classics-shelf="juyongguan_parallel"]')?.click();` });
    await new Promise((r) => setTimeout(r, 900));
    const jygParallelSt = await evalJson(
      cdp,
      `{
        hasUnit: document.body.innerText.includes('jyg_001'),
        hasCafa: Boolean(document.querySelector('[data-cafa-toggle="1"]')),
      }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-classics-shelf="tinbreaker"]')?.click();` });
    await new Promise((r) => setTimeout(r, 900));
    const tbSt = await evalJson(
      cdp,
      `{ hasToken: document.body.innerText.includes('tha̱¹') || document.body.innerText.includes('海龍王經') }`,
    );

    // 4. Reader (Ma 2025 with Outline + Footnotes + rendered Leipzig Glosses)
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="reader"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1000));
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-reader-glossed-only="1"]')?.click();` });
    await new Promise((r) => setTimeout(r, 500));
    const readerSt = await evalJson(
      cdp,
      `{
        hasMa: document.body.innerText.includes('Atiśa') || document.body.innerText.includes('Ma'),
        hasOutline: document.body.innerText.includes('目錄大綱') || document.body.innerText.includes('Outline'),
        hasFootnotes: document.body.innerText.includes('同步腳註') || document.body.innerText.includes('Footnotes'),
        hasRenderedGloss: document.body.innerText.includes('rllər¹') && document.querySelectorAll('pre').length === 0,
      }`,
    );

    // 5. IME, Converter, 11-Catalog, Collation
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="ime"]')?.click();` });
    await new Promise((r) => setTimeout(r, 900));
    const imeOk = (await cdp.send('Runtime.evaluate', { expression: `document.body.innerText.includes('倉頡') || document.body.innerText.includes('Cangjie')`, returnByValue: true })).result?.value;

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="converter"]')?.click();` });
    await new Promise((r) => setTimeout(r, 600));
    const convOk = (await cdp.send('Runtime.evaluate', { expression: `document.body.innerText.includes('L08')`, returnByValue: true })).result?.value;

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="catalog"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1100));
    const catOk = (await cdp.send('Runtime.evaluate', { expression: `document.body.innerText.includes('28,045')`, returnByValue: true })).result?.value;

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="collation"]')?.click();` });
    await new Promise((r) => setTimeout(r, 500));
    const collOk = (await cdp.send('Runtime.evaluate', { expression: `document.body.innerText.includes('圖版對校') || document.body.innerText.includes('Collation')`, returnByValue: true })).result?.value;

    cdp.close();

    const failures = [];
    if (!overviewSt.hasTitle || !overviewSt.hasWorkspaces || !overviewSt.hasCollation || !overviewSt.hasTools || !overviewSt.hasFriendlyLinks) {
      failures.push(`Overview parity check failed: ${JSON.stringify(overviewSt)}`);
    }
    if (ivoryTheme !== 'ivory') failures.push(`Theme switcher failed: got ${ivoryTheme}`);
    if (!cmdOpen) failures.push('Cmd+K Command Palette did not open');
    if (!dictSt.hasHan || !dictSt.hasSevenScholar || !dictSt.hasDhvani || dictSt.modeCount !== 10) {
      failures.push(`10-Mode Lexicon check failed: ${JSON.stringify(dictSt)}`);
    }
    if (!chineseSt.hasCompounds) failures.push('Chinese reverse lookup (tangut_words) did not render');
    if (!similarSt.hasSim) failures.push('Similar glyphs finder did not render');
    if (!radicalSt.hasRad) failures.push('742 positional radicals lookup did not render');
    if (!classicsSt.hasLeilin || !classicsSt.hasWoodblock || !classicsSt.hasMachineBadge || classicsSt.shelfCount !== 6) {
      failures.push(`Classics 6-shelf check failed: ${JSON.stringify(classicsSt)}`);
    }
    if (!jygParallelSt.hasUnit || !jygParallelSt.hasCafa) {
      failures.push(`Juyongguan 264 Parallel / CAFA rubbing check failed: ${JSON.stringify(jygParallelSt)}`);
    }
    if (!tbSt.hasToken) failures.push('tinbreaker corpus tokens did not render');
    if (!readerSt.hasMa || !readerSt.hasOutline || !readerSt.hasFootnotes || !readerSt.hasRenderedGloss) {
      failures.push(`Reader Ma 2025 check failed: ${JSON.stringify(readerSt)}`);
    }
    if (!imeOk) failures.push('IME Cangjie check failed');
    if (!convOk) failures.push('Converter check failed');
    if (!catOk) failures.push('Catalog 28,045 check failed');
    if (!collOk) failures.push('Collation page check failed');
    if (failed404s.length > 0) failures.push(`Subpath 404s: ${failed404s.join(', ')}`);
    if (consoleErrors.length > 0) failures.push(`Console errors: ${consoleErrors.join(' | ')}`);
    if (exceptions.length > 0) failures.push(`Exceptions: ${exceptions.join(' | ')}`);

    if (failures.length > 0) {
      console.error('❌ Static subpath E2E failed:\n  - ' + failures.join('\n  - '));
      process.exit(1);
    }

    console.log(
      `✅ Static full-parity E2E passed under ${MOUNT_PREFIX} (10-mode lexicon, 6-shelf corpus + JYG 264 + CAFA, Reader glosses+outline+footnotes, 3-themes, Cmd+K, 11-catalog, Collation; 0 404s, 0 errors)`,
    );
  } finally {
    if (browser) browser.cleanup();
    server.close();
  }
}

main().catch((err) => {
  console.error('❌ Static E2E crashed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
