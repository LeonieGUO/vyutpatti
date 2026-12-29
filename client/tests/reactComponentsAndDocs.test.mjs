import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const BUNDLE_DIR = process.env.VYUTPATTI_CLIENT_TEST_BUNDLE_DIR;
assert.ok(BUNDLE_DIR, 'VYUTPATTI_CLIENT_TEST_BUNDLE_DIR must be set by run_client_tests.mjs');

const importBundle = (name) => import(pathToFileURL(path.join(BUNDLE_DIR, name)).href);

test('React SSR: TangutCorpusTierBadge and TangutCorpusTierNotice render all 3 tiers cleanly', async () => {
  const { createElement, renderToStaticMarkup, I18nProvider, TangutCorpusTierBadge, TangutCorpusTierNotice } =
    await importBundle('reactComponentsSsr.mjs');

  for (const tier of [3, 2, 1]) {
    const badgeHtml = renderToStaticMarkup(
      createElement(
        I18nProvider,
        null,
        createElement(TangutCorpusTierBadge, { tier, showPriorityHint: true }),
      ),
    );
    assert.ok(badgeHtml.includes('<span'), `Tier ${tier} badge should render span markup`);
    assert.ok(badgeHtml.includes('Tier') || badgeHtml.includes('層') || badgeHtml.includes('一') || badgeHtml.includes('二') || badgeHtml.includes('三'));

    const noticeHtml = renderToStaticMarkup(
      createElement(
        I18nProvider,
        null,
        createElement(TangutCorpusTierNotice, { tier, sourceName: 'Sample Sūtra' }),
      ),
    );
    assert.ok(noticeHtml.includes('Sample Sūtra'));
  }
});

test('React SSR: TangutBuddhistEntryCard renders public entries cleanly and shows local-only provenance when overlay attached', async () => {
  const { createElement, renderToStaticMarkup, I18nProvider, TangutBuddhistEntryCard } =
    await importBundle('reactComponentsSsr.mjs');

  const sampleEntry = {
    t: '𗪚𗞞',
    zh: '般若波羅蜜',
    gx: 'po̱¹ teṃ¹',
    ghc: '*pa-te',
    cat: 'prajna',
    st: 'bilingual-pair',
    freq: 42,
    skt: 'prajñāpāramitā',
    tib: 'shes rab kyi pha rol tu phyin pa',
    srcs: ['《般若心經》'],
  };

  // Public mode: no private overlay
  const publicHtml = renderToStaticMarkup(
    createElement(
      I18nProvider,
      null,
      createElement(TangutBuddhistEntryCard, {
        entry: sampleEntry,
        store: null,
        onJumpToLexicon: () => {},
        onSendToGloss: () => {},
      }),
    ),
  );
  assert.ok(publicHtml.includes('𗪚𗞞'), 'Should render Tangut headword');
  assert.ok(publicHtml.includes('般若波羅蜜'), 'Should render Chinese gloss');
  assert.ok(publicHtml.includes('prajñāpāramitā'), 'Should render Sanskrit equivalent');
  assert.ok(!publicHtml.includes('僅存本機'), 'Public mode must not render private local-only overlay badges');

  // Local-only private provenance overlay mode
  const privateStore = {
    meta: {},
    entries: [sampleEntry],
    byTangut: new Map([[sampleEntry.t, sampleEntry]]),
    searchIndex: [],
    privateOverlay: {
      available: true,
      entryCount: 1,
      entries: {
        [sampleEntry.t]: {
          headword: sampleEntry.t,
          status: 'verified',
          freqBreakdown: {
            totalLocalHits: 14,
            verifiedGlossHits: 5,
            importedGlossHits: 4,
            documentHits: 3,
            parallelHits: 1,
            ancientBookHits: 1,
          },
          provenance: [
            {
              docId: 'local-doc-1',
              docTitle: 'Private Local Reference Study',
              paragraphId: 'p-1',
              pageNumber: 12,
              snippet: '本地私密引證片段',
            },
          ],
          privateExamples: [
            {
              tangut: '𗪚𗞞𗫂',
              zh: '般若波羅蜜多',
              source: 'Private Reference p.12',
            },
          ],
          userNote: '本機私人校勘筆記',
        },
      },
    },
  };

  const localHtml = renderToStaticMarkup(
    createElement(
      I18nProvider,
      null,
      createElement(TangutBuddhistEntryCard, {
        entry: sampleEntry,
        store: privateStore,
        onJumpToLexicon: () => {},
        onSendToGloss: () => {},
      }),
    ),
  );
  assert.ok(localHtml.includes('𗪚𗞞'));
  assert.ok(localHtml.includes('已審定'), 'Should render verified overlay badge');
  assert.ok(localHtml.includes('42/14'), 'Should render public/local frequency breakdown');
});

test('React SSR: TangutVerbEntryCard renders public status, public witness & local-only provenance overlay cleanly', async () => {
  const { createElement, renderToStaticMarkup, I18nProvider, TangutVerbEntryCard } =
    await importBundle('reactComponentsSsr.mjs');

  const sampleVerb = {
    a: '𘃡',
    b: '𗣬',
    gxA: 'vi¹',
    ghcA: 'wji¹',
    gxB: 'vo¹',
    ghcB: 'wjo¹',
    zh: '做；為',
    en: 'do, make',
    vol: 'autonomous',
    tr: 'vt',
    quad: 'tr_auto',
    cls: 'class1',
    frame: 'ERG-ABS/AntiERG',
    frameDetail: 'ERG-ABS frame',
    curated: true,
    status: 'verified',
    freq: 1151,
    ex: { tangut: '𗯩𘒏𘏷𘎐𘃡', chinese: '分番到達', source: '《類林》西夏譯本' },
  };

  const publicHtml = renderToStaticMarkup(
    createElement(
      I18nProvider,
      null,
      createElement(TangutVerbEntryCard, {
        entry: sampleVerb,
        store: null,
        onJumpToLexicon: () => {},
        onSendToGloss: () => {},
      }),
    ),
  );
  assert.ok(publicHtml.includes('𘃡') && publicHtml.includes('𗣬'));
  assert.ok(publicHtml.includes('已審定'), 'Should render public verified badge');
  assert.ok(publicHtml.includes('《類林》西夏譯本'), 'Should render public corpus witness citation');
  assert.ok(!publicHtml.includes('僅存本機'), 'Public mode must not show local-only overlay');

  const localVerbStore = {
    meta: {},
    entries: [sampleVerb],
    byStem: new Map([[sampleVerb.a, sampleVerb]]),
    searchIndex: [],
    privateOverlay: {
      version: 1,
      builtAt: '2026-12-29T00:00:00Z',
      totalVerbs: 1,
      countsByStatus: { verified: 1, scholarly: 0, draft: 0 },
      withProvenance: 1,
      withPrivateExamples: 1,
      withAnyExample: 1,
      freqBasisZh: 'test',
      freqBasisEn: 'test',
      entries: {
        [sampleVerb.a]: {
          status: 'verified',
          statusSource: 'auto',
          freqBreakdown: {
            totalLocalHits: 27,
            stemAHits: 20,
            stemBHits: 7,
            verifiedGlossHits: 10,
            importedGlossHits: 5,
            draftGlossHits: 2,
            documentHits: 6,
            parallelHits: 2,
            ancientBookHits: 2,
            glossaryMdHits: 0,
            topSources: [],
          },
          provenance: [
            {
              kind: 'document',
              label: 'Local Verb Study',
              ref: 'p.10',
              docId: 'doc-1',
              paragraphId: 'p-1',
              localOnly: true,
            },
          ],
          privateExamples: [
            {
              tangut: '𗣬𗧓',
              chinese: '我做',
              source: 'Local Corpus',
              status: 'verified',
              localOnly: true,
            },
          ],
        },
      },
    },
  };

  const localHtml = renderToStaticMarkup(
    createElement(
      I18nProvider,
      null,
      createElement(TangutVerbEntryCard, {
        entry: sampleVerb,
        store: localVerbStore,
        onJumpToLexicon: () => {},
        onSendToGloss: () => {},
      }),
    ),
  );
  assert.ok(localHtml.includes('1151/27例'), 'Should display public/local verb frequency breakdown');
  assert.ok(localHtml.includes('僅存本機'), 'Should display local-only provenance overlay');
});

test('React SSR: ErrorBoundary renders children normally and exposes getDerivedStateFromError fallback state', async () => {
  const { createElement, renderToStaticMarkup, ErrorBoundary, ConfirmDialogView } =
    await importBundle('reactComponentsSsr.mjs');
  const html = renderToStaticMarkup(
    createElement(ErrorBoundary, { scopeLabel: 'TestScope' }, createElement('div', null, 'OK-CHILD')),
  );
  assert.ok(html.includes('OK-CHILD'));
  const derived = ErrorBoundary.getDerivedStateFromError(new Error('Simulated render crash'));
  assert.deepEqual(derived, { hasError: true, errorMessage: 'Simulated render crash' });

  const dialogHtml = renderToStaticMarkup(
    createElement(ConfirmDialogView, {
      open: true,
      title: 'Delete Document',
      message: 'Delete this paper?',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      danger: true,
      onConfirm: () => {},
      onCancel: () => {},
    }),
  );
  assert.ok(dialogHtml.includes('role="dialog"'), 'ConfirmDialogView must expose role="dialog"');
  assert.ok(dialogHtml.includes('aria-modal="true"'), 'ConfirmDialogView must expose aria-modal="true"');
  assert.ok(dialogHtml.includes('Delete Document'));
  assert.ok(dialogHtml.includes('Delete this paper?'));
});

test('docs/app.js helpers: esc(), escJsAttr(), and preglossSid() prevent XSS/quote breakout and match shards', () => {
  const appJs = fs.readFileSync(path.join(REPO_ROOT, 'docs/app.js'), 'utf8');

  const extractFn = (name) => {
    const start = appJs.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `docs/app.js must define function ${name}`);
    let depth = 0;
    let inBody = false;
    for (let i = start; i < appJs.length; i++) {
      const ch = appJs[i];
      if (ch === '{') {
        depth++;
        inBody = true;
      } else if (ch === '}') {
        depth--;
        if (inBody && depth === 0) {
          return appJs.slice(start, i + 1);
        }
      }
    }
    throw new Error(`Could not locate closing brace for ${name}`);
  };

  const sandbox = {};
  vm.runInNewContext(
    `${extractFn('esc')}\n${extractFn('escJsAttr')}\n${extractFn('preglossSid')}\nthis.esc = esc; this.escJsAttr = escJsAttr; this.preglossSid = preglossSid;`,
    sandbox,
  );

  // 1. esc() must escape all 5 HTML-sensitive characters including single quote
  assert.equal(
    sandbox.esc(`a&b<c>d"e'f`),
    'a&amp;b&lt;c&gt;d&quot;e&#39;f',
  );

  // 2. escJsAttr() must keep Tibetan Wylie apostrophes & hostile JS/HTML payloads inside single-quoted JS & double-quoted HTML attribute
  const wyliePayload = `rje 'byung`;
  const escapedWylie = sandbox.escJsAttr(wyliePayload);
  assert.ok(!escapedWylie.includes(`'`), 'escJsAttr must not leave raw single quotes');
  assert.ok(!escapedWylie.includes(`"`), 'escJsAttr must not leave raw double quotes');

  const xssPayload = `'); alert("xss"); // <img src=x>`;
  const escapedXss = sandbox.escJsAttr(xssPayload);
  assert.ok(!escapedXss.includes(`'`), 'escJsAttr must neutralize single quote breakout');
  assert.ok(!escapedXss.includes(`"`), 'escJsAttr must neutralize double quote breakout');
  assert.ok(!escapedXss.includes(`<`), 'escJsAttr must escape angle brackets');
  // Decode HTML entities like browser attribute parser does, then evaluate as a single-quoted JS string literal
  const htmlDecoded = escapedXss
    .replace(/&#39;/g, `'`)
    .replace(/&quot;/g, `"`)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  const parsedJsString = vm.runInNewContext(`'${htmlDecoded}'`);
  assert.equal(parsedJsString, xssPayload, 'Round-tripped JS string inside HTML onclick must equal original literal payload without executing');

  // 3. preglossSid() must produce valid 2-char hex shard IDs that exist in docs/webdata/pregloss_shards/
  const sid = sandbox.preglossSid('𗫂');
  assert.match(sid, /^[0-9a-f]{2}$/);
  assert.ok(
    fs.existsSync(path.join(REPO_ROOT, 'docs/webdata/pregloss_shards', `${sid}.json`)),
    `pregloss shard ${sid}.json should exist`,
  );
});
