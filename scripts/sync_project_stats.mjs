#!/usr/bin/env node
/**
 * Single Source of Truth generator & CI verifier for Vyutpatti webdata counts and content-hash cache-busters.
 *
 * Reads live datasets from `docs/webdata/` and generates:
 *   1. `docs/webdata/project_stats.json`
 *   2. `client/src/generated/projectStats.ts`
 *
 * Usage:
 *   node scripts/sync_project_stats.mjs          # update generated files
 *   node scripts/sync_project_stats.mjs --check  # verify zero drift (for CI)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const WEBDATA_DIR = path.join(REPO_ROOT, 'docs', 'webdata');
const DUPLICATE_CLIENT_WEBDATA_DIR = path.join(REPO_ROOT, 'client', 'public', 'webdata');

const CHECK_MODE = process.argv.includes('--check');

const HASHED_FILES = [
  'tangut_chars.json',
  'tangut_words.json',
  'han_index.json',
  'tangut_radicals.json',
  'font_maps.json',
  'juyongguan_corpus.json',
  'tinbreaker_corpus.json',
  'wenhai_index.json',
  'suijin_ancient_book.json',
  'leilin_ancient_book.json',
  'ezang15_ancient_book.json',
  'tangut_catalog_2024.json',
  'tangut_catalog_extra.json.gz',
  'tangut_verb_dictionary.json',
  'tangut_buddhist_lexicon.json',
  'tangut_buddhist_fewshot_bank.json',
  'tangut_philology_ext.json.gz',
  'tangut_cangjie.json.gz',
  'reader_ma_2025.json',
  'mkpoli/tangut-strokes.json.gz',
  'mkpoli/tangut-wenhai.json.gz',
  'mkpoli/tangut-rhymes.json.gz',
  'mkpoli/tangut-gong-rhymes.json',
  'mkpoli/tangut-chinese-rhymes.json',
  'mkpoli/tangut-tibetan-rhymes.json',
];

function sha256Short(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
}

function readJson(relPath) {
  const full = path.join(WEBDATA_DIR, relPath);
  if (relPath.endsWith('.gz')) {
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(full)).toString('utf8'));
  }
  return JSON.parse(fs.readFileSync(full, 'utf8'));
}

function countJsonFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  return fs.readdirSync(dirPath).filter((f) => !f.startsWith('.') && f.endsWith('.json')).length;
}

function computeStats() {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));

  const han = readJson('han_index.json');
  const radicals = readJson('tangut_radicals.json');
  const chars = readJson('tangut_chars.json');
  const words = readJson('tangut_words.json');
  const buddhist = readJson('tangut_buddhist_lexicon.json');
  const verbs = readJson('tangut_verb_dictionary.json');
  const wenhai = readJson('wenhai_index.json');
  const catalogBase = readJson('tangut_catalog_2024.json');
  const catalogExtra = readJson('tangut_catalog_extra.json.gz');
  const juyongguan = readJson('juyongguan_corpus.json');
  const tinbreaker = readJson('tinbreaker_corpus.json');
  const suijin = readJson('suijin_ancient_book.json');
  const leilin = readJson('leilin_ancient_book.json');
  const ezang15 = readJson('ezang15_ancient_book.json');

  const hashes = {};
  for (const rel of HASHED_FILES) {
    const full = path.join(WEBDATA_DIR, rel);
    if (fs.existsSync(full)) {
      hashes[rel] = sha256Short(full);
    }
  }

  // Deterministic composite version hash for dict_shards & pregloss_shards
  const shardVerHash = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        han: hashes['han_index.json'] || '',
        dictShardCount: countJsonFiles(path.join(WEBDATA_DIR, 'dict_shards')),
        preglossShardCount: countJsonFiles(path.join(WEBDATA_DIR, 'pregloss_shards')),
      }),
    )
    .digest('hex')
    .slice(0, 10);

  const catalogBaseEntries = Array.isArray(catalogBase.entries) ? catalogBase.entries.length : 0;
  const catalogExtraEntries = Array.isArray(catalogExtra.rows) ? catalogExtra.rows.length : 0;

  return {
    appVersion: pkg.version || '1.0.0',
    dataVer: shardVerHash,
    counts: {
      hanEntries: Array.isArray(han) ? han.length : 0,
      radicals: Array.isArray(radicals) ? radicals.length : 0,
      charEntries: Array.isArray(chars) ? chars.length : 0,
      wordEntries: Array.isArray(words) ? words.length : 0,
      buddhistEntries: Array.isArray(buddhist.entries) ? buddhist.entries.length : 0,
      buddhistWithTibetan: Number(buddhist.withTibetan || 0),
      buddhistWithSanskrit: Number(buddhist.withSanskrit || 0),
      verbEntries: Array.isArray(verbs.entries) ? verbs.entries.length : 0,
      wenhaiEntries: Array.isArray(wenhai.entries) ? wenhai.entries.length : 0,
      catalogBaseEntries,
      catalogExtraEntries,
      catalogTotalEntries: catalogBaseEntries + catalogExtraEntries,
      juyongguanGlossEntries: Array.isArray(juyongguan.gloss) ? juyongguan.gloss.length : 0,
      juyongguanParallelEntries: Array.isArray(juyongguan.parallel) ? juyongguan.parallel.length : 0,
      tinbreakerEntries: Array.isArray(tinbreaker.items)
        ? tinbreaker.items.length
        : Array.isArray(tinbreaker.entries)
          ? tinbreaker.entries.length
          : Array.isArray(tinbreaker)
            ? tinbreaker.length
            : 0,
      suijinEntries: Array.isArray(suijin.entries) ? suijin.entries.length : 0,
      leilinEntries: Array.isArray(leilin.entries) ? leilin.entries.length : 0,
      ezang15Entries: Array.isArray(ezang15.entries) ? ezang15.entries.length : 0,
    },
    versions: {
      buddhistLexicon: String(buddhist.version || ''),
      verbDictionary: String(verbs.version || ''),
      catalogExtra: String(catalogExtra.version || ''),
    },
    hashes,
  };
}

function renderClientTs(stats) {
  return [
    '// AUTO-GENERATED by `scripts/sync_project_stats.mjs` — DO NOT EDIT BY HAND.',
    '// Run `npm run sync-stats` after updating any dataset in `docs/webdata/`.',
    '',
    `export const PROJECT_STATS = ${JSON.stringify(stats, null, 2)} as const;`,
    '',
    'export type WebdataAssetKey = keyof typeof PROJECT_STATS.hashes;',
    '',
    'export function formatStatCount(n: number): string {',
    "  return n.toLocaleString('en-US');",
    '}',
    '',
    'function getBasePrefix(): string {',
    '  const raw =',
    '    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL || "/";',
    "  return raw.endsWith('/') ? raw : `${raw}/`;",
    '}',
    '',
    'export function assetUrl(relPath: string): string {',
    "  const clean = relPath.replace(/^\\/+/, '');",
    '  return `${getBasePrefix()}${clean}`;',
    '}',
    '',
    'export function webdataUrl(relPath: string): string {',
    "  const clean = relPath.replace(/^\\/+/, '').replace(/^webdata\\//, '');",
    '  const hashes = PROJECT_STATS.hashes as Record<string, string>;',
    '  const ver = hashes[clean] || PROJECT_STATS.dataVer;',
    '  return `${getBasePrefix()}webdata/${clean}?v=${ver}`;',
    '}',
    '',
  ].join('\n');
}

function renderDocsInlineBlock(stats) {
  const compact = JSON.stringify({
    dataVer: stats.dataVer,
    counts: stats.counts,
    hashes: stats.hashes,
  });
  return [
    '  /* @generated-project-stats:start */',
    `  const PROJECT_STATS = ${compact};`,
    '  const DATA_VER = PROJECT_STATS.dataVer;',
    '  function webdataUrl(relPath) {',
    "    const clean = String(relPath || '').replace(/^\\.\\//, '').replace(/^\\/+/, '').replace(/^webdata\\//, '');",
    '    const ver = (PROJECT_STATS.hashes && PROJECT_STATS.hashes[clean]) || DATA_VER;',
    "    return './webdata/' + clean + '?v=' + ver;",
    '  }',
    '  /* @generated-project-stats:end */',
  ].join('\n');
}

function syncOrCheckFile(filePath, expectedContent, label, failures) {
  const exists = fs.existsSync(filePath);
  const current = exists ? fs.readFileSync(filePath, 'utf8') : null;
  if (current === expectedContent) return false;
  if (CHECK_MODE) {
    failures.push(`${label} is out of sync (${path.relative(REPO_ROOT, filePath)})`);
    return false;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, expectedContent, 'utf8');
  return true;
}

function main() {
  const failures = [];

  if (fs.existsSync(DUPLICATE_CLIENT_WEBDATA_DIR)) {
    const leftover = fs.readdirSync(DUPLICATE_CLIENT_WEBDATA_DIR).filter((n) => n !== '.DS_Store');
    if (leftover.length > 0) {
      failures.push(
        `Duplicate client/public/webdata/ files detected (${leftover.join(', ')}). Keep docs/webdata/ as the single source of truth.`,
      );
    }
  }

  // Verify zero duplicate fonts or chimera.wasm in client/public/
  const sharedFonts = [
    'CharisSIL-Italic.woff2',
    'CharisSIL-Regular.woff2',
    'PlangothicP1-Regular.woff2',
    'PlangothicP2-Regular.woff2',
    'Qomolangma-Betsu.woff2',
    'Tangut_N4694_V17.woff2',
    'TiroDevanagariSanskrit-Regular.woff2',
  ];
  for (const fontName of sharedFonts) {
    if (fs.existsSync(path.join(REPO_ROOT, 'client', 'public', 'fonts', fontName))) {
      failures.push(
        `Duplicate font client/public/fonts/${fontName} detected. Keep docs/fonts/ as the single source of truth.`,
      );
    }
  }
  if (fs.existsSync(path.join(REPO_ROOT, 'client', 'public', 'wasm', 'chimera.wasm'))) {
    failures.push(
      'Duplicate client/public/wasm/chimera.wasm detected. Keep docs/wasm/chimera.wasm as the single source of truth.',
    );
  }

  // Verify workspace package.json versions stay aligned with root package.json
  const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  for (const subPkgRel of ['client/package.json', 'server/package.json']) {
    const subPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, subPkgRel), 'utf8'));
    if (subPkg.version !== rootPkg.version) {
      failures.push(
        `${subPkgRel} version (${subPkg.version}) does not match root package.json (${rootPkg.version}).`,
      );
    }
  }

  const stats = computeStats();

  // 1. docs/webdata/project_stats.json
  const jsonPath = path.join(WEBDATA_DIR, 'project_stats.json');
  const jsonContent = `${JSON.stringify(stats, null, 2)}\n`;
  const changedJson = syncOrCheckFile(jsonPath, jsonContent, 'project_stats.json', failures);

  // 2. client/src/generated/projectStats.ts
  const tsPath = path.join(REPO_ROOT, 'client', 'src', 'generated', 'projectStats.ts');
  const tsContent = renderClientTs(stats);
  const changedTs = syncOrCheckFile(tsPath, tsContent, 'client projectStats.ts', failures);

  // 3. Inline generated block in docs/app.js (if present)
  const appJsPath = path.join(REPO_ROOT, 'docs', 'app.js');
  let changedAppJs = false;
  if (fs.existsSync(appJsPath)) {
    const appJsRaw = fs.readFileSync(appJsPath, 'utf8');
    const markerRe = / {2}\/\* @generated-project-stats:start \*\/[\s\S]*?\/\* @generated-project-stats:end \*\//;
    if (markerRe.test(appJsRaw)) {
      const nextAppJs = appJsRaw.replace(markerRe, renderDocsInlineBlock(stats));
      changedAppJs = syncOrCheckFile(appJsPath, nextAppJs, 'docs/app.js generated stats block', failures);
    } else {
      failures.push('docs/app.js is missing @generated-project-stats markers');
    }
  }

  // 4. Guard README.md against stale catalog counts or contradictory numbers
  const readmePath = path.join(REPO_ROOT, 'README.md');
  if (fs.existsSync(readmePath)) {
    const readmeText = fs.readFileSync(readmePath, 'utf8');
    if (/\b9-Catalog\b|\b9 Unified Manuscript Catalogs\b|9 大編目|九大編目/.test(readmeText)) {
      failures.push('README.md contains stale "9-Catalog" / "九大編目" wording (must be 11 catalogs).');
    }
    if (/\b102 total\b|\(72 tests\)/.test(readmeText)) {
      failures.push('README.md contains stale test counts (102 total / 72 tests).');
    }
    if (/Vyutpatti-Tangut-OCR v4\.[0-9]\b/.test(readmeText)) {
      failures.push('README.md contains stale Vyutpatti-Tangut-OCR v4.x version (must match v5.1 across all sections).');
    }
  }
  const docsIndexPath = path.join(REPO_ROOT, 'docs', 'index.html');
  if (fs.existsSync(docsIndexPath)) {
    const docsHtml = fs.readFileSync(docsIndexPath, 'utf8');
    if (/Vyutpatti-Tangut-OCR v4\.[0-9]\b/.test(docsHtml)) {
      failures.push('docs/index.html contains stale Vyutpatti-Tangut-OCR v4.x version.');
    }
  }

  if (failures.length > 0) {
    console.error('❌ Project stats check failed:');
    for (const f of failures) console.error(`  - ${f}`);
    if (CHECK_MODE) {
      console.error('Run `npm run sync-stats` to regenerate synchronized stats & cache-busters.');
    }
    process.exit(1);
  }

  const c = stats.counts;
  console.log(
    `${CHECK_MODE ? '✅ Verified' : '✅ Synced'} project_stats.json (han=${c.hanEntries}, words=${c.wordEntries}, buddhist=${c.buddhistEntries}, verbs=${c.verbEntries}, catalog=${c.catalogTotalEntries}, dataVer=${stats.dataVer})` +
      (!CHECK_MODE
        ? ` [updated: json=${changedJson}, ts=${changedTs}, app.js=${changedAppJs}]`
        : ''),
  );
}

main();
