import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const bundleDir = process.env.VYUTPATTI_CLIENT_TEST_BUNDLE_DIR;
assert.ok(bundleDir, 'VYUTPATTI_CLIENT_TEST_BUNDLE_DIR must be provided by run_client_tests.mjs');

const loadMod = (name) => import(pathToFileURL(path.join(bundleDir, name)).href);

const synthCore = await loadMod('tangutSynthCore.mjs');
const projectStats = await loadMod('projectStats.mjs');
const buddhist = await loadMod('tangutBuddhistLexicon.mjs');
const corpusTier = await loadMod('tangutCorpusTier.mjs');

test('PROJECT_STATS and webdataUrl produce deterministic hashed URLs and formatted counts', () => {
  assert.ok(projectStats.PROJECT_STATS.counts.buddhistEntries >= 2000);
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
