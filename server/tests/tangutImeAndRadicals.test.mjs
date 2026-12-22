import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-ime-test-'));
process.env.VYUTPATTI_DATA_DIR = tmpDir;

const {
  getTangutCangjieRoots,
  queryTangutIme,
  listTangutRadicals,
  searchTangutByRadicals,
  findSimilarTangutGlyphs,
  searchTangutByChineseMeaning,
} = await import('../dist/tangutImeService.js');

function seedMiniDictDb() {
  const dbPath = path.join(tmpDir, 'tangut_dict_text.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE dict_meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE han_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      headword TEXT NOT NULL, entry_type TEXT NOT NULL, reading TEXT NOT NULL,
      gong_reading TEXT NOT NULL, rhyme TEXT NOT NULL, kls_code TEXT NOT NULL,
      four_corner TEXT NOT NULL, strokes TEXT NOT NULL, chinese_trans TEXT NOT NULL,
      gloss_summary TEXT NOT NULL, shape_note TEXT NOT NULL, phon_note TEXT NOT NULL,
      source_page TEXT NOT NULL, examples_json TEXT NOT NULL, example_count INTEGER NOT NULL DEFAULT 0,
      search_blob_lower TEXT NOT NULL, rich_detail_json TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE han_examples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ex_tangut TEXT NOT NULL UNIQUE, ex_chinese TEXT NOT NULL, citation TEXT NOT NULL,
      citation_book TEXT NOT NULL, headwords_csv TEXT NOT NULL, gloss_context TEXT NOT NULL,
      search_blob_lower TEXT NOT NULL
    );
    CREATE TABLE li_index (lookup_key TEXT NOT NULL, key_type TEXT NOT NULL, page_id TEXT NOT NULL);
  `);

  const ins = db.prepare(`
    INSERT INTO han_entries (
      headword, entry_type, reading, gong_reading, rhyme, kls_code,
      four_corner, strokes, chinese_trans, gloss_summary, shape_note,
      phon_note, source_page, examples_json, example_count, search_blob_lower, rich_detail_json
    ) VALUES (?, 'head', ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', '[]', ?, '', ?)
  `);

  ins.run(
    '𘙩', 'tśhji', 'tśhji¹', '1.10', '5391 / 0985 / 5256', '1721/61', '14', '直', '泣；哭泣',
    '𘙩 𗥸𗡼𗊽𗡼', 6,
    JSON.stringify({ radical: '左𘨸右𘨸', senses: [{ num: '㊀', text: '泣（动）。' }] }),
  );
  ins.run(
    '𗥸', 'mji', 'mji¹', '1.11', '1000 / 0980 / 1000', '1721/60', '14', '米', '泣；涕泣',
    '', 4,
    JSON.stringify({ radical: '左𘨸右𘠴', senses: [{ num: '㊀', text: '泣，涕泣。' }] }),
  );
  ins.run(
    '𗊽', 'nju', 'nju¹', '1.03', '1001 / 0981 / 1001', '3021/10', '12', '泥', '泪；眼泪',
    '', 3,
    JSON.stringify({ radical: '左𘠣右𘨸', senses: [{ num: '㊀', text: '泪。' }] }),
  );
  db.close();
}

test('Tangut Online IME, radical search, similar-glyph scoring, and Chinese semantic jump work end-to-end', () => {
  seedMiniDictDb();

  // 1. Online IME: Four-corner & XHZD serial lookup from bundled 6,090-entry table
  const fcRes = queryTangutIme({ mode: 'four_corner', q: '122161', page: 1, pageSize: 5 });
  assert.ok(fcRes.candidates.some((c) => c.tangut === '𘙩' && c.xhzdNo === '0985'));

  const noRes = queryTangutIme({ mode: 'xhzd_no', q: '0985', page: 1, pageSize: 5 });
  assert.equal(noRes.candidates[0]?.tangut, '𘙩');

  // 2. Radical listing & multi-component intersection
  const rads = listTangutRadicals({ limit: 20 });
  assert.ok(rads.radicals.some((r) => r.glyph === '𘨸' && r.count === 3));

  const byRad = searchTangutByRadicals({ components: ['𘨸'], position: '左' });
  const hitChars = byRad.matches.map((m) => m.headword);
  assert.ok(hitChars.includes('𘙩'));
  assert.ok(hitChars.includes('𗥸'));
  assert.ok(!hitChars.includes('𗊽'));

  // 3. Visually similar glyphs: both 𗥸 (左𘨸 + 14画) and 𗊽 (右𘨸) share 𘨸 & shape_note with 𘙩
  const sim = findSimilarTangutGlyphs({ char: '𘙩', limit: 10 });
  assert.equal(sim.target, '𘙩');
  const topHws = sim.similar.slice(0, 3).map((s) => s.headword);
  assert.ok(topHws.includes('𗥸'), `Expected 𗥸 in top similar glyphs, got ${topHws.join(',')}`);
  assert.ok(sim.similar.some((s) => s.headword === '𗥸' && s.reasons.some((r) => r.includes('𘨸'))));

  // 4. Chinese semantic lookup (including Traditional 淚 -> Simplified 泪)
  const zhRes = searchTangutByChineseMeaning({ q: '泣' });
  assert.ok(zhRes.matches.some((m) => m.headword === '𘙩'));

  const tradRes = searchTangutByChineseMeaning({ q: '淚' });
  assert.ok(tradRes.matches.some((m) => m.headword === '𗊽'));

  // 5. Tangut Cangjie IME (Hulenkius/rime_tangutcjkk + mkpoli/tangut-input)
  const rootsInfo = getTangutCangjieRoots();
  assert.ok(rootsInfo.count >= 11000, `Expected >= 11,000 Cangjie pairs, got ${rootsInfo.count}`);
  assert.equal(Object.keys(rootsInfo.roots).length, 26);
  assert.ok((rootsInfo.roots.m || []).length >= 1);

  const cjExact = queryTangutIme({ mode: 'cangjie', q: 'msbu', page: 1, pageSize: 5 });
  assert.equal(cjExact.resolvedMode, 'cangjie');
  assert.equal(cjExact.candidates[0]?.tangut, '𗀀');
  assert.equal(cjExact.candidates[0]?.cangjieCode, 'msbu');
  assert.ok(cjExact.candidates[0]?.englishGloss && cjExact.candidates[0].englishGloss.length > 0);

  const cjPrefix = queryTangutIme({ mode: 'cangjie', q: 'msb', page: 1, pageSize: 10 });
  assert.ok(cjPrefix.total >= 1);
  assert.ok((cjPrefix.nextKeys?.u || 0) >= 1, 'Expected u to be a valid continuation after msb');

  // Tangut component input via p-prefix
  const cjComp = queryTangutIme({ mode: 'cangjie', q: 'pa', page: 1, pageSize: 10 });
  assert.ok(cjComp.candidates.some((c) => c.tangut === '𘢋'));

  // 1-edit fuzzy near-match fallback
  const cjNear = queryTangutIme({ mode: 'cangjie', q: 'msbz', page: 1, pageSize: 10 });
  assert.equal(cjNear.nearMatch, true);
  assert.ok(cjNear.candidates.some((c) => c.tangut === '𗀀'));

  // 6. Enriched English gloss lookup (C27Ezx/TangutTranslator)
  const enRes = searchTangutByChineseMeaning({ q: 'transliteration', limit: 20 });
  assert.ok(enRes.total > 0, 'Expected English gloss search to match enriched TangutTranslator entries');

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
