import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const bundleDir = process.env.VYUTPATTI_CLIENT_TEST_BUNDLE_DIR;
assert.ok(bundleDir, 'VYUTPATTI_CLIENT_TEST_BUNDLE_DIR must be provided by run_client_tests.mjs');

const loadMod = (name) => import(pathToFileURL(path.join(bundleDir, name)).href);

const synthCore = await loadMod('tangutSynthCore.mjs');
const lexiconCore = await loadMod('tangutLexiconCore.mjs');
const projectStats = await loadMod('projectStats.mjs');
const buddhist = await loadMod('tangutBuddhistLexicon.mjs');
const corpusTier = await loadMod('tangutCorpusTier.mjs');

test('PROJECT_STATS and webdataUrl produce deterministic hashed URLs and formatted counts', () => {
  assert.ok(projectStats.PROJECT_STATS.counts.buddhistEntries >= 1800);
  assert.ok(projectStats.PROJECT_STATS.counts.verbEntries >= 800);
  assert.ok(projectStats.PROJECT_STATS.counts.hanEntries >= 25000);
  assert.equal(projectStats.formatStatCount(2162), '2,162');

  const url = projectStats.webdataUrl('tangut_buddhist_lexicon.json');
  assert.match(url, /^\/webdata\/tangut_buddhist_lexicon\.json\?v=[0-9a-f]{10}$/);
});

test('tangutBuddhistLexicon normalizes Traditional/Simplified Chinese, ASCII phonetics & ranks exact matches first', () => {
  assert.equal(buddhist.normalizeChineseQuery('菩萨 经论'), '菩薩 經論');
  assert.equal(buddhist.normalizeAsciiPhon('po̱¹ teṃ¹'), 'po tem');

  const entries = [
    {
      t: '𘏞𘛛',
      gx: 'po̱¹ teṃ¹',
      ghc: 'po¹ tjɨj¹',
      zh: '菩提；正覺',
      tib: 'byang chub',
      skt: 'Bodhi',
      en: 'awakening',
      cat: 'terms',
      st: 'sinitic-loan',
      freq: 107,
    },
    {
      t: '𘏞𘛛𗢭',
      gx: 'po̱¹ teṃ¹ sjɨ¹',
      ghc: 'po¹ tjɨj¹ sjɨ¹',
      zh: '菩提心',
      tib: 'byang chub sems',
      skt: 'bodhicitta',
      en: 'mind of awakening',
      cat: 'terms',
      st: 'bilingual-pair',
      freq: 85,
    },
  ];
  const store = {
    meta: {
      version: '2.4.0',
      title: 't',
      titleEn: 't',
      totalEntries: 2,
      withTibetan: 2,
      withSanskrit: 2,
      categories: {},
      styles: {},
    },
    entries,
    byTangut: new Map(entries.map((e) => [e.t, e])),
    searchIndex: entries.map((entry) => {
      const rawAll = `${entry.t} ${entry.zh} ${entry.tib} ${entry.skt} ${entry.en}`;
      const zhNorm = buddhist.normalizeChineseQuery(rawAll);
      const phonNorm = buddhist.normalizeAsciiPhon(`${entry.gx} ${entry.ghc} ${entry.tib} ${entry.skt} ${entry.en}`);
      return { entry, norm: `${zhNorm} ${phonNorm}`, phonNorm, zhNorm };
    }),
  };

  // Exact Tangut headword ranks #1 ahead of longer compound
  const exactHits = buddhist.searchBuddhistLexicon(store, '𘏞𘛛', 10);
  assert.equal(exactHits.length, 2);
  assert.equal(exactHits[0].t, '𘏞𘛛');

  // Simplified Chinese query matches Traditional entry
  const simpHits = buddhist.searchBuddhistLexicon(store, '菩提心', 10);
  assert.equal(simpHits[0].t, '𘏞𘛛𗢭');

  // Sanskrit / Tibetan phonetic search works
  const sktHits = buddhist.searchBuddhistLexicon(store, 'bodhicitta', 10);
  assert.equal(sktHits[0].t, '𘏞𘛛𗢭');
});

test('shared/tangutSynthCore parses all 7 scholar systems and applies Gong 2025 tone prosody', () => {
  const gx = synthCore.parseGX202411('rur¹', true);
  assert.ok(gx && gx.tone === 1 && gx.segments.length >= 2);

  const ghc = synthCore.parseGHC('njij²', false);
  assert.ok(ghc && ghc.tone === 2);

  const poly = synthCore.parsePoly2026('lô', true);
  assert.ok(poly && poly.tone === 1);

  const miyake = synthCore.parseMiyake2019('¹lo₁', true);
  assert.ok(miyake && miyake.tone === 1);

  const kyc = synthCore.parseKycSof('ngi̯on¹', 'kyc', true);
  assert.ok(kyc && kyc.tone === 1);

  const nishida = synthCore.parseNishida1966('lɔɦ¹', true);
  assert.ok(nishida && nishida.tone === 1);

  // Gong (2025) "First-Ping-Highest" prosody for polysyllabic foot
  const tones = synthCore.assignProsodicTones([gx, ghc], 0, 1);
  assert.equal(tones.length, 2);
  assert.equal(tones[0].isPeak, true);
  assert.ok(tones[0].start > tones[1].start);

  // Vocal mastering preserves length and produces finite samples
  const rawPcm = new Float32Array(2048);
  for (let i = 0; i < rawPcm.length; i++) rawPcm[i] = Math.sin(i * 0.05) * 0.3;
  const mastered = synthCore.masterVocalPCM(rawPcm, 48000, 'male');
  assert.ok(mastered.length >= rawPcm.length);
  assert.ok(mastered.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.0));
});

test('classifyTangutCorpusTier classifies Tier 3 parallel vs Tier 2 near-parallel vs Tier 1 native texts', () => {
  const tier3 = corpusTier.classifyTangutCorpusTier({
    sourceDoc: '《居庸關》西夏文陀羅尼',
  });
  const tier2 = corpusTier.classifyTangutCorpusTier({
    sourceDoc: '《類林》卷二',
  });
  const tier1 = corpusTier.classifyTangutCorpusTier({
    sourceDoc: '《碎金》',
  });
  assert.equal(tier3, 3);
  assert.equal(tier2, 2);
  assert.equal(tier1, 1);
});

test('shared/tangutLexiconCore filters & ranks Buddhist Lexicon and Verbinator entries consistently', () => {
  assert.equal(lexiconCore.LEXICON_STATUS_META.verified.en, 'Verified');
  assert.equal(lexiconCore.normalizeChineseQuery('金刚 萨埵'), '金剛 薩埵');
  assert.equal(lexiconCore.normalizeAsciiPhon('mji̱j¹ rdo rje'), 'mjij rdo rje');

  const budEntries = [
    { t: '𗍥𘟙', zh: '金剛', lit: '堅石', st: 'tibetan-calque', cat: 'tantra', status: 'verified', freq: 120 },
    { t: '𗍥𘟙𘝞', zh: '金剛藏', lit: '堅石藏', st: 'general', cat: 'tantra', status: 'scholarly', freq: 35 },
    { t: '𗩴𗄈', zh: '比丘', st: 'sinitic-loan', cat: 'vinaya', status: 'draft', freq: 40 },
  ];
  const budIdx = budEntries.map((entry) => ({
    entry,
    zhNorm: lexiconCore.normalizeChineseQuery(`${entry.t} ${entry.zh} ${entry.lit || ''}`),
    phonNorm: lexiconCore.normalizeAsciiPhon(entry.t === '𗍥𘟙' ? 'rdo rje vajra' : 'bhiksu'),
  }));

  // Empty query + default filters returns empty list
  assert.deepEqual(lexiconCore.filterAndRankBuddhistEntries(budIdx, { query: '' }), []);

  // Exact Tangut match ranks first
  const exactBud = lexiconCore.filterAndRankBuddhistEntries(budIdx, { query: '𗍥𘟙' });
  assert.deepEqual(exactBud.map((e) => e.t), ['𗍥𘟙', '𗍥𘟙𘝞']);

  // Simplified Chinese query + status filter
  const simpBud = lexiconCore.filterAndRankBuddhistEntries(budIdx, { query: '金刚', status: 'verified' });
  assert.deepEqual(simpBud.map((e) => e.t), ['𗍥𘟙']);

  // Length & category filter
  const len3Bud = lexiconCore.filterAndRankBuddhistEntries(budIdx, { query: '', cat: 'tantra', len: '3' });
  assert.deepEqual(len3Bud.map((e) => e.t), ['𗍥𘟙𘝞']);

  const verbEntries = [
    { a: '𘃡', b: '𗣬', zh: '作；做', vol: 'autonomous', tr: 'vt', cls: 'class1', frame: 'ERG-ABS/AntiERG', tplSlot: 'deriv_1', curated: true, status: 'verified', freq: 300 },
    { a: '𗓁', b: '𗔘', zh: '聽見；聞', vol: 'heteronomous', tr: 'vt', cls: 'class1', frame: 'EXP-ABS/AntiERG', curated: true, status: 'scholarly', freq: 90 },
    { a: '𗩱', zh: '能；可', vol: 'both', tr: 'aux', cls: 'invariant', frame: 'CAUS/APPL', tplSlot: 'aux_true', curated: false, status: 'draft', freq: 50 },
  ];
  const verbIdx = verbEntries.map((entry) => ({
    entry,
    zhNorm: lexiconCore.normalizeChineseQuery(`${entry.a} ${entry.b || ''} ${entry.zh}`),
    phonNorm: lexiconCore.normalizeAsciiPhon(entry.a === '𗓁' ? 'thos' : 'wji'),
  }));

  // Stem B lookup ranks exact match
  assert.deepEqual(lexiconCore.filterAndRankVerbEntries(verbIdx, { query: '𗣬' }).map((e) => e.a), ['𘃡']);
  // Tibetan phonetic lookup + heteronomous filter
  assert.deepEqual(lexiconCore.filterAndRankVerbEntries(verbIdx, { query: 'thos', vol: 'heteronomous' }).map((e) => e.a), ['𗓁']);
  // Template slot filter (`aux_true` and `tpl_suffix`)
  assert.deepEqual(lexiconCore.filterAndRankVerbEntries(verbIdx, { query: '', dirFlex: 'aux_true' }).map((e) => e.a), ['𗩱']);
  assert.deepEqual(lexiconCore.filterAndRankVerbEntries(verbIdx, { query: '', dirFlex: 'tpl_suffix' }).map((e) => e.a), ['𘃡']);
});
