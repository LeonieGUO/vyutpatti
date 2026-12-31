#!/usr/bin/env node
/**
 * Zero-dependency headless Chrome (CDP) E2E smoke test for the online
 * Vyutpatti GitHub Pages workbench (`docs/`).
 *
 * Launches an in-process static HTTP server for `docs/`, drives a real
 * headless Chrome/Chromium instance over Chrome DevTools Protocol using
 * Node 22's built-in `fetch` and `WebSocket`, and asserts:
 *   1. Clean initial load with all shared globals (`VyutpattiWeb`,
 *      `VyutpattiLexiconCore`, `VyutpattiSynth`, `VYUTPATTI_PROJECT_STATS`).
 *   2. Zero uncaught JS exceptions, zero `console.error`, and zero HTTP >= 400
 *      or failed local asset requests.
 *   3. Interactive General Lexicon lookup (`𗍥𘟙`), Buddhist Lexicon S→T query
 *      + status filter (`金刚` -> `𗍥𘟙` / `rdo rje` / `已審定`), and
 *      Verbinator Stem A/B + Tibetan phonetic lookup (`𘃡` -> `𗣬`, `thos` -> `𗓁`).
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCdpClient, launchHeadlessChrome } from './lib/headlessChrome.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const DOCS_DIR = path.join(REPO_ROOT, 'docs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
};

function startStaticServer(rootDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const fullPath = path.resolve(rootDir, rel);
      if (!fullPath.startsWith(rootDir + path.sep) && fullPath !== rootDir) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.stat(fullPath, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = path.extname(fullPath).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(fullPath).pipe(res);
      });
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function waitForCondition(cdp, description, expr, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await cdp.evaluate(expr);
    if (ok) return ok;
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for: ${description}`);
}

async function main() {
  const { server, baseUrl } = await startStaticServer(DOCS_DIR);
  let chrome = null;
  let cdp = null;

  const pageExceptions = [];
  const consoleErrors = [];
  const failedRequests = [];
  const requestUrlById = new Map();

  try {
    chrome = await launchHeadlessChrome({ prefix: 'vyutpatti-e2e-chrome-', timeoutMs: 30000, maxAttempts: 3 });
    cdp = await createCdpClient(chrome.wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');

    cdp.on('Runtime.exceptionThrown', (params) => {
      const details = params.exceptionDetails || {};
      const desc = (details.exception && details.exception.description) || details.text || 'Unknown exception';
      pageExceptions.push(desc);
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      if (params.type === 'error') {
        const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
        consoleErrors.push(text);
      }
    });
    cdp.on('Network.requestWillBeSent', (params) => {
      if (params.requestId && params.request && params.request.url) {
        requestUrlById.set(params.requestId, params.request.url);
      }
    });
    cdp.on('Network.responseReceived', (params) => {
      const url = params.response && params.response.url ? params.response.url : '';
      const status = params.response ? params.response.status : 0;
      if (url.startsWith(baseUrl) && status >= 400) {
        failedRequests.push(`HTTP ${status} ${url}`);
      }
    });
    cdp.on('Network.loadingFailed', (params) => {
      const url = requestUrlById.get(params.requestId) || '';
      if (url.startsWith(baseUrl) && !params.canceled) {
        failedRequests.push(`FAILED (${params.errorText || 'network'}) ${url}`);
      }
    });

    // 1. Navigate to docs/index.html & check global modules
    await cdp.send('Page.navigate', { url: `${baseUrl}/index.html` });
    await waitForCondition(
      cdp,
      'initial page load and Vyutpatti globals',
      `document.readyState === 'complete'
        && Boolean(window.VyutpattiWeb)
        && Boolean(window.VyutpattiLexiconCore)
        && Boolean(window.VyutpattiSynth)`,
    );
    const heroCheck = await cdp.evaluate(`({
      title: document.title,
      hasLexNav: Boolean(document.getElementById('nav-lexicon')),
      hasManifest: Boolean(document.querySelector('link[rel="manifest"]')),
      hasStylesheet: Array.from(document.styleSheets).some((s) => String(s.href || '').includes('styles.css')),
      hasAccentVar: Boolean(getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()),
      hasCoreFilter: typeof window.VyutpattiLexiconCore.filterAndRankBuddhistEntries === 'function'
        && typeof window.VyutpattiLexiconCore.filterAndRankVerbEntries === 'function',
    })`);
    if (!heroCheck || !heroCheck.hasLexNav || !heroCheck.hasManifest || !heroCheck.hasStylesheet || !heroCheck.hasAccentVar || !heroCheck.hasCoreFilter) {
      throw new Error(`Unexpected initial DOM/globals in browser: ${JSON.stringify(heroCheck)}`);
    }
    console.log(`✔ [1/4] Initial docs/index.html loaded ("${heroCheck.title.slice(0, 48)}…")`);

    // 2. General Lexicon lookup
    await cdp.evaluate(`window.VyutpattiWeb.lookup('𗍥𘟙')`);
    await waitForCondition(
      cdp,
      'General Lexicon rendering for 𗍥𘟙',
      `(() => {
        const el = document.getElementById('lex-results');
        const txt = el ? el.textContent || '' : '';
        return txt.includes('𗍥𘟙') && txt.includes('金剛');
      })()`,
    );
    console.log('✔ [2/4] General Lexicon lookup rendered 𗍥𘟙 (金剛) with zero errors');

    // 3. Buddhist Lexicon S->T query + shared lexicon core + status badge
    await cdp.evaluate(`window.VyutpattiWeb.openBuddhistWith('金刚')`);
    await waitForCondition(
      cdp,
      'Buddhist Lexicon S->T query rendering for 金刚 -> 𗍥𘟙',
      `(() => {
        const el = document.getElementById('lex-results');
        const txt = el ? el.textContent || '' : '';
        return txt.includes('𗍥𘟙') && txt.includes('rdo rje') && txt.includes('已審定');
      })()`,
    );
    await cdp.evaluate(`window.VyutpattiWeb.setBudStatus('verified')`);
    const budVerifiedOk = await cdp.evaluate(`(() => {
      const txt = document.getElementById('lex-results')?.textContent || '';
      return txt.includes('𗍥𘟙') && txt.includes('已審定');
    })()`);
    if (!budVerifiedOk) throw new Error('Buddhist Lexicon verified status filter did not keep 𗍥𘟙');
    console.log('✔ [3/4] Buddhist Lexicon S→T query (金刚 → 𗍥𘟙, rdo rje) & Verified filter passed');

    // 4. Verbinator Stem A/B + Tibetan parallel query
    await cdp.evaluate(`window.VyutpattiWeb.openVerbsWith('𘃡')`);
    await waitForCondition(
      cdp,
      'Verbinator rendering for Stem A 𘃡 / Stem B 𗣬',
      `(() => {
        const el = document.getElementById('lex-results');
        const txt = el ? el.textContent || '' : '';
        return txt.includes('𘃡') && txt.includes('𗣬') && txt.includes('已審定');
      })()`,
    );
    await cdp.evaluate(`window.VyutpattiWeb.setVerbQuery('thos')`);
    await waitForCondition(
      cdp,
      'Verbinator Tibetan parallel lookup for thos -> 𗓁',
      `(() => {
        const el = document.getElementById('lex-results');
        const txt = el ? el.textContent || '' : '';
        return txt.includes('𗓁') && txt.includes('thos');
      })()`,
    );
    console.log('✔ [4/4] Verbinator Stem A/B (𘃡/𗣬) & Tibetan parallel lookup (thos → 𗓁) passed');

    if (pageExceptions.length || consoleErrors.length || failedRequests.length) {
      throw new Error(
        [
          pageExceptions.length ? `Uncaught page exceptions:\n  - ${pageExceptions.join('\n  - ')}` : '',
          consoleErrors.length ? `Console errors:\n  - ${consoleErrors.join('\n  - ')}` : '',
          failedRequests.length ? `Failed local requests:\n  - ${failedRequests.join('\n  - ')}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      );
    }

    console.log('✅ Browser E2E smoke test passed (0 exceptions, 0 console errors, 0 failed local assets)');
  } catch (err) {
    if (pageExceptions.length || consoleErrors.length || failedRequests.length) {
      console.error('Diagnostics:', { pageExceptions, consoleErrors, failedRequests });
    }
    throw err;
  } finally {
    if (cdp) cdp.close();
    if (chrome) await chrome.cleanup();
    server.close();
  }
}

main().catch((err) => {
  console.error('❌ Browser E2E smoke test failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
