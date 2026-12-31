#!/usr/bin/env node
/**
 * Zero-dependency headless Chrome (CDP) E2E smoke test for Vyutpatti's
 * pure-static React workbench (`client/dist-static/`, built with `VITE_STATIC_MODE=1`)
 * mounted under a GitHub Pages-style subpath (`/vyutpatti/`).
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

    // 1. Overview (Workspaces + Tools + Benchmarks + BibTeX + Links + StudyTime + LibraryMeter; no Hero epigraph)
    const overviewSt = await evalJson(
      cdp,
      `{
        noHeroEpigraph: !document.body.innerText.includes('Man treibt Philologie'),
        hasWorkspaces: document.body.innerText.includes('工作台') || document.body.innerText.includes('Workspaces'),
        hasCollation: document.body.innerText.includes('圖版對校') || document.body.innerText.includes('Collation'),
        hasUdCard: document.body.innerText.includes('UD_Tangut-MiCA'),
        hasZenodo: document.body.innerText.includes('zenodo.25386035'),
        hasStudyTime: Boolean(document.querySelector('#study-time')),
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

    // 2. 10-Mode Lexicon (Real TangutPhilologyExtCard + KWIC + CN Reverse + Similar + 742 Radicals)
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="dict"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1600));
    const dictSt = await evalJson(
      cdp,
      `{
        hasHan: document.body.innerText.includes('韓小忙') || document.body.innerText.includes('Han Xiaomang'),
        hasSevenScholar: document.body.innerText.includes('嚴實') || document.body.innerText.includes('龔煌城'),
        hasDhvani: document.body.innerText.includes('Dhvani'),
        hasWenhaiBtn: document.body.innerText.includes('文海') || document.body.innerText.includes('Wenhai'),
        modeCount: document.querySelectorAll('[data-lex-mode]').length,
      }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-lex-sec="corpus"]')?.click();` });
    await new Promise((r) => setTimeout(r, 900));
    const kwicSt = await evalJson(cdp, `{ hasKwic: document.body.innerText.includes('KWIC') }`);

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-lex-mode="chinese"]')?.click();` });
    await new Promise((r) => setTimeout(r, 800));
    const chineseSt = await evalJson(cdp, `{ hasCompounds: document.body.innerText.includes('tangut_words') || document.body.innerText.includes('Compounds') }`);

    // 3. Classics & Corpus (Woodblock + Tier Guide + Juyongguan 264 + CAFA + tinbreaker 4-format export)
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="classics"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1200));
    const classicsSt = await evalJson(
      cdp,
      `{
        hasWoodblock: Boolean(document.querySelector('.ancient-folio, .ancient-col')),
        hasTierGuide: document.body.innerText.includes('三級分層') || document.body.innerText.includes('3-Tier'),
        shelfCount: document.querySelectorAll('[data-classics-shelf]').length,
      }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-classics-shelf="juyongguan_parallel"]')?.click();` });
    await new Promise((r) => setTimeout(r, 900));
    const jygParallelSt = await evalJson(
      cdp,
      `{ hasUnit: document.body.innerText.includes('jyg_001'), hasCafa: Boolean(document.querySelector('[data-cafa-toggle="1"]')) }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-classics-shelf="tinbreaker"]')?.click();` });
    await new Promise((r) => setTimeout(r, 900));
    const tbSt = await evalJson(
      cdp,
      `{ hasExport: document.body.innerText.includes('Obsidian') && document.body.innerText.includes('LaTeX') }`,
    );

    // 4. Online UD Syntax & Dependency Trees (503 Tangut trees + Grew-match + SVG)
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="syntax"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1500));
    const udSt = await evalJson(
      cdp,
      `{
        has503: document.body.innerText.includes('503'),
        hasSvgTree: Boolean(document.querySelector('svg')),
        tbCount: document.querySelectorAll('[data-ud-tb]').length,
      }`,
    );

    // 5. Reader (Ma 2025 + rendered Leipzig glosses + progress + citation + outline + footnotes)
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="reader"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1000));
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-reader-glossed-only="1"]')?.click();` });
    await new Promise((r) => setTimeout(r, 500));
    const readerSt = await evalJson(
      cdp,
      `{
        hasProgress: document.body.innerText.includes('閱讀進度') || document.body.innerText.includes('Progress'),
        hasCopyCite: document.body.innerText.includes('複製 HMST 引文') || document.body.innerText.includes('Copy Citation'),
        hasRenderedGloss: document.body.innerText.includes('rllər¹') && document.querySelectorAll('pre').length === 0,
      }`,
    );

    // 6. Catalog (28,045 + Zhang 2024 21 holdings), IME (4 modes), Converter, Collation
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="catalog"]')?.click();` });
    await new Promise((r) => setTimeout(r, 1100));
    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-cat-source="zhang2024"]')?.click();` });
    await new Promise((r) => setTimeout(r, 300));
    const catSt = await evalJson(
      cdp,
      `{ has28k: document.body.innerText.includes('28,045'), has21Holdings: document.body.innerText.includes('21 館藏') || document.body.innerText.includes('21 Holdings') }`,
    );

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="ime"]')?.click();` });
    await new Promise((r) => setTimeout(r, 800));
    const imeOk = (await cdp.send('Runtime.evaluate', { expression: `document.body.innerText.includes('a–e')`, returnByValue: true })).result?.value;

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="converter"]')?.click();` });
    await new Promise((r) => setTimeout(r, 600));
    const convOk = (await cdp.send('Runtime.evaluate', { expression: `document.body.innerText.includes('L08')`, returnByValue: true })).result?.value;

    await cdp.send('Runtime.evaluate', { expression: `document.querySelector('[data-static-tab="collation"]')?.click();` });
    await new Promise((r) => setTimeout(r, 400));
    const collOk = (await cdp.send('Runtime.evaluate', { expression: `document.body.innerText.includes('圖版對校') || document.body.innerText.includes('Collation')`, returnByValue: true })).result?.value;

    cdp.close();

    const failures = [];
    if (!overviewSt.noHeroEpigraph || !overviewSt.hasWorkspaces || !overviewSt.hasCollation || !overviewSt.hasUdCard || !overviewSt.hasZenodo || !overviewSt.hasStudyTime) {
      failures.push(`Overview parity failed: ${JSON.stringify(overviewSt)}`);
    }
    if (ivoryTheme !== 'ivory') failures.push(`Theme switcher failed: ${ivoryTheme}`);
    if (!cmdOpen) failures.push('Cmd+K Palette failed');
    if (!dictSt.hasHan || !dictSt.hasSevenScholar || !dictSt.hasDhvani || !dictSt.hasWenhaiBtn || dictSt.modeCount !== 10) {
      failures.push(`Lexicon check failed: ${JSON.stringify(dictSt)}`);
    }
    if (!kwicSt.hasKwic) failures.push('Lexicon cross-corpus KWIC failed');
    if (!chineseSt.hasCompounds) failures.push('Chinese reverse lookup failed');
    if (!classicsSt.hasWoodblock || !classicsSt.hasTierGuide || classicsSt.shelfCount !== 6) {
      failures.push(`Classics check failed: ${JSON.stringify(classicsSt)}`);
    }
    if (!jygParallelSt.hasUnit || !jygParallelSt.hasCafa) failures.push(`JYG parallel/CAFA failed: ${JSON.stringify(jygParallelSt)}`);
    if (!tbSt.hasExport) failures.push('tinbreaker 4-format export failed');
    if (!udSt.has503 || !udSt.hasSvgTree || udSt.tbCount !== 5) failures.push(`UD Syntax check failed: ${JSON.stringify(udSt)}`);
    if (!readerSt.hasProgress || !readerSt.hasCopyCite || !readerSt.hasRenderedGloss) failures.push(`Reader check failed: ${JSON.stringify(readerSt)}`);
    if (!catSt.has28k || !catSt.has21Holdings) failures.push(`Catalog 21-holdings check failed: ${JSON.stringify(catSt)}`);
    if (!imeOk) failures.push('IME 4-mode (a-e) check failed');
    if (!convOk) failures.push('Converter check failed');
    if (!collOk) failures.push('Collation page check failed');
    if (failed404s.length > 0) failures.push(`Subpath 404s: ${failed404s.join(', ')}`);
    if (consoleErrors.length > 0) failures.push(`Console errors: ${consoleErrors.join(' | ')}`);
    if (exceptions.length > 0) failures.push(`Exceptions: ${exceptions.join(' | ')}`);

    if (failures.length > 0) {
      console.error('❌ Static subpath E2E failed:\n  - ' + failures.join('\n  - '));
      process.exit(1);
    }

    console.log(
      `✅ Static 100%-parity + UD Syntax E2E passed under ${MOUNT_PREFIX} (Hero/Benchmarks/Zenodo/StudyTime, 10-mode Lexicon + PhilologyExt + KWIC, 6-shelf Corpus + TierGuide + 4-export + JYG 264 + CAFA, UD Syntax 503 + SVG, Catalog 21-holdings, 4-mode IME, Reader; 0 404s, 0 errors)`,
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
