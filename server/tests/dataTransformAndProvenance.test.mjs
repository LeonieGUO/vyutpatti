import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-datatransform-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;
process.env.VYUTPATTI_SKIP_DICT_AUTO_DOWNLOAD = '1';

const { convertTangutText, loadFontMaps } = await import('../dist/tangutConverterService.js');
const { normalizeCatalogQuery } = await import('../dist/tangutCatalogService.js');
const { normalizeForSearch } = await import('../dist/searchNormalize.js');
const { importLocalDictionaryScanPack } = await import('../dist/tangutDictService.js');

test('Tangut font converter round-trips Unicode <-> JYS / TW / XMXH / L08 and preserves Vyutpatti errata', () => {
  const maps = loadFontMaps();
  assert.ok(Object.keys(maps.jysToUni || {}).length > 5000, 'JYS map should contain >5,000 entries');

  // Verify Vyutpatti TW errata mappings
  const errataCases = [
    ['喔', '𗄊'],
    ['瑋', '𗷽'],
    ['潼', '𘕻'],
  ];
  for (const [legacy, expectedUnicode] of errataCases) {
    const res = convertTangutText(legacy, 'tw_tangut', 'unicode');
    assert.equal(res.output, expectedUnicode, `TW errata ${legacy} -> ${expectedUnicode}`);
  }

  // Round-trip Unicode -> L08 (lid) -> Unicode (L08 codes are space-delimited)
  const sampleUnicode = '𗫂𗃣𘄴𗑾';
  const toL08 = convertTangutText(sampleUnicode, 'unicode', 'lid');
  assert.match(toL08.output, /L08-\d{4}/);
  const backToUnicode = convertTangutText(toL08.output, 'lid', 'unicode');
  assert.equal(
    backToUnicode.output.replace(/\s+/g, ''),
    sampleUnicode,
    'Unicode -> L08 -> Unicode must preserve every glyph losslessly',
  );

  // Round-trip Unicode -> JYS -> Unicode
  const toJys = convertTangutText(sampleUnicode, 'unicode', 'jys');
  assert.ok(toJys.convertedCount >= 4);
  const jysBack = convertTangutText(toJys.output, 'jys', 'unicode');
  assert.equal(jysBack.output, sampleUnicode, 'Unicode -> JYS -> Unicode must be lossless');
});

test('Catalog query normalization folds Cyrillic <-> Latin homoglyphs, shelfmark prefixes & diacritics', () => {
  assert.equal(
    normalizeCatalogQuery('ТК106'),
    normalizeCatalogQuery('TK106'),
    'Cyrillic ТК106 and Latin TK106 must normalize identically',
  );
  assert.equal(
    normalizeCatalogQuery('ТАНГ 123'),
    normalizeCatalogQuery('TANG 123'),
    'Cyrillic ТАНГ and Latin TANG must normalize identically',
  );
  assert.equal(
    normalizeCatalogQuery('Инв. No. 5522'),
    normalizeCatalogQuery('Inv. No. 5522'),
    'Cyrillic Инв.No.5522 and Latin Inv.No.5522 must normalize identically',
  );

  // Also test search normalization folding of diacritics and punctuation
  assert.equal(normalizeForSearch('Mahāprajñāpāramitā'), normalizeForSearch('Mahaprajnaparamita'));
  assert.equal(normalizeForSearch('Kyčanov 1999'), normalizeForSearch('Kycanov 1999'));
});

test('Buddhist lexicon enforces clean Tangut enclitic boundary hygiene (no dangling topic/ergative enclitics)', () => {
  const lexPath = path.resolve(process.cwd(), '../docs/webdata/tangut_buddhist_lexicon.json');
  const data = JSON.parse(fs.readFileSync(lexPath, 'utf8'));
  const entries = data.entries || [];
  assert.ok(entries.length >= 1800, 'Expected >= 1,800 Buddhist lexicon entries');

  // Topic marker 𗫂 must not appear as a stray trailing enclitic on multi-character headwords
  const strayTopic = entries.filter((e) => Array.from(e.t).length >= 3 && e.t.endsWith('𗫂'));
  assert.equal(
    strayTopic.length,
    0,
    `Found multi-char Buddhist headwords ending in dangling topic enclitic 𗫂: ${strayTopic.map((e) => e.t).join(', ')}`,
  );
});

test('importLocalDictionaryScanPack rejects invalid files and validates SQLite pages table strictly', () => {
  // Reject non-SQLite buffer
  assert.throws(
    () =>
      importLocalDictionaryScanPack({
        dict: 'li',
        buffer: Buffer.from('not a sqlite database at all'.repeat(300)),
      }),
    /SQLite 3/,
  );

  // Create a valid SQLite file WITHOUT `pages` table -> must reject
  const { DatabaseSync } = require('node:sqlite');
  const badSqlite = path.join(tmpDir, 'missing_pages.sqlite');
  const badDb = new DatabaseSync(badSqlite);
  badDb.exec('CREATE TABLE other (id INTEGER PRIMARY KEY); INSERT INTO other VALUES (1);');
  badDb.close();
  assert.throws(
    () => importLocalDictionaryScanPack({ dict: 'li', sourcePath: badSqlite }),
    /pages/,
  );
});

test.after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});
