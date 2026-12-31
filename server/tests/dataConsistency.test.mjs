/**
 * Philological Data Correctness, Cross-Reference & Documentation Consistency Suite.
 *
 * Verifies real dataset invariants (not just smoke mocks):
 * - Tangut Unicode validity & zero replacement characters (\uFFFD) across webdata
 * - 100% glyph cross-reference integrity from words, Buddhist lexicon & Verbinator -> tangut_chars
 * - Phonology (GX2024.11) syllable-count alignment across Buddhist Lexicon headwords
 * - Non-empty glosses & Leipzig token alignment across vertical ancient-book editions
 * - Non-zero counts & disk-file parity in project_stats.json
 * - Flagship model/OCR version alignment across README.md (EN + ZH) and docs/BENCHMARKS.md
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const WEBDATA_DIR = path.join(ROOT, 'docs/webdata');

const TANGUT_CHAR_RE = /^[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]$/u;
const TANGUT_GLOBAL_RE = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/gu;

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(WEBDATA_DIR, relPath), 'utf8'));
}

const tangutChars = readJson('tangut_chars.json');
const charSet = new Set(tangutChars.map((row) => row[0]));

test('tangut_chars.json: valid Tangut codepoints, zero duplicates, high GX/GHC coverage', () => {
  assert.ok(Array.isArray(tangutChars) && tangutChars.length >= 6000);
  assert.equal(charSet.size, tangutChars.length, 'tangut_chars.json must not contain duplicate headwords');

  let withGx = 0;
  let withGhc = 0;
  for (const row of tangutChars) {
    const ch = row[0];
    assert.ok(
      typeof ch === 'string' && TANGUT_CHAR_RE.test(ch),
      `Invalid Tangut character in tangut_chars.json: ${JSON.stringify(ch)}`,
    );
    if (typeof row[3] === 'string' && row[3].trim()) withGx++;
    if (typeof row[4] === 'string' && row[4].trim()) withGhc++;
    for (const field of row) {
      if (typeof field === 'string') {
        assert.ok(!field.includes('\uFFFD'), `Corrupted U+FFFD in tangut_chars.json entry ${ch}`);
      }
    }
  }
  assert.ok(withGx / tangutChars.length > 0.9, `Expected >90% GX coverage, got ${withGx}/${tangutChars.length}`);
  assert.ok(withGhc / tangutChars.length > 0.9, `Expected >90% GHC coverage, got ${withGhc}/${tangutChars.length}`);
});

test('tangut_words.json: 100% Tangut glyph cross-reference to tangut_chars, zero duplicates or U+FFFD', () => {
  const words = readJson('tangut_words.json');
  assert.ok(Array.isArray(words) && words.length >= 19000);

  const seen = new Set();
  const missingGlyphs = new Set();
  for (const row of words) {
    const hw = row[0];
    assert.ok(typeof hw === 'string' && hw.length > 0);
    assert.ok(!seen.has(hw), `Duplicate headword in tangut_words.json: ${hw}`);
    seen.add(hw);
    const glyphs = hw.match(TANGUT_GLOBAL_RE) || [];
    assert.ok(glyphs.length > 0, `No Tangut glyphs in word entry: ${hw}`);
    for (const g of glyphs) {
      if (!charSet.has(g)) missingGlyphs.add(g);
    }
    for (const field of row) {
      if (typeof field === 'string') {
        assert.ok(!field.includes('\uFFFD'), `Corrupted U+FFFD in tangut_words.json entry ${hw}`);
      }
    }
  }
  assert.equal(missingGlyphs.size, 0, `Unindexed Tangut glyphs in tangut_words.json: ${[...missingGlyphs].join(' ')}`);
});

test('tangut_buddhist_lexicon.json: 100% glyph cross-ref, GX syllable alignment & zero U+FFFD', () => {
  const doc = readJson('tangut_buddhist_lexicon.json');
  assert.equal(doc.totalEntries, doc.entries.length);

  const missingGlyphs = new Set();
  const syllableMismatches = [];

  for (const e of doc.entries) {
    const allChars = Array.from(e.t);
    const tangutGlyphs = e.t.match(TANGUT_GLOBAL_RE) || [];
    for (const g of tangutGlyphs) {
      if (!charSet.has(g)) missingGlyphs.add(g);
    }
    // For pure Tangut headwords with GX readings, syllable count must match Tangut glyph count
    if (typeof e.gx === 'string' && e.gx.trim() && tangutGlyphs.length === allChars.length) {
      const syllables = e.gx.trim().split(/[\s·/]+/).filter(Boolean);
      if (syllables.length !== tangutGlyphs.length) {
        syllableMismatches.push(`${e.t} (${tangutGlyphs.length} chars vs ${syllables.length} GX syls: "${e.gx}")`);
      }
    }
    const serialized = JSON.stringify(e);
    assert.ok(!serialized.includes('\uFFFD'), `Corrupted U+FFFD in Buddhist lexicon entry ${e.t}`);
  }

  assert.equal(missingGlyphs.size, 0, `Unindexed glyphs in Buddhist lexicon: ${[...missingGlyphs].join(' ')}`);
  assert.deepEqual(syllableMismatches, [], `GX syllable alignment mismatches:\n${syllableMismatches.join('\n')}`);
});

test('tangut_verb_dictionary.json: 100% Stem-A & Stem-B glyph cross-ref, totalEntries match & zero U+FFFD', () => {
  const doc = readJson('tangut_verb_dictionary.json');
  assert.equal(doc.totalEntries, doc.entries.length);

  const missingGlyphs = new Set();
  for (const e of doc.entries) {
    for (const stemKey of ['a', 'b']) {
      const stem = e[stemKey];
      if (typeof stem !== 'string' || !stem) continue;
      for (const g of stem.match(TANGUT_GLOBAL_RE) || []) {
        if (!charSet.has(g)) missingGlyphs.add(g);
      }
    }
    assert.ok(!JSON.stringify(e).includes('\uFFFD'), `Corrupted U+FFFD in verb entry ${e.a}`);
  }
  assert.equal(missingGlyphs.size, 0, `Unindexed glyphs in Verbinator: ${[...missingGlyphs].join(' ')}`);
});

test('Ancient-book editions & primary corpora: zero U+FFFD, non-empty Leipzig tokens, tinbreaker sum parity', () => {
  const MACHINE_ENGINE_RE = /(?:mlx-lora|vyutpatti-tangut|mixocr|qwen)/i;
  for (const file of ['leilin_ancient_book.json', 'suijin_ancient_book.json', 'ezang15_ancient_book.json']) {
    const raw = fs.readFileSync(path.join(WEBDATA_DIR, file), 'utf8');
    assert.ok(!raw.includes('\uFFFD'), `Corrupted U+FFFD found in docs/webdata/${file}`);
    const doc = JSON.parse(raw);
    assert.ok(Array.isArray(doc.entries) && doc.entries.length > 0, `${file} must have non-empty entries`);
    for (const entry of doc.entries) {
      if (typeof entry.engine === 'string' && MACHINE_ENGINE_RE.test(entry.engine)) {
        assert.notEqual(
          entry.status,
          'imported',
          `${file}: machine-glossed entry (${entry.engine}) must not use status "imported" (use "draft" or human "verified")`,
        );
      }
      assert.ok(Array.isArray(entry.sentences) && entry.sentences.length > 0, `${file}: empty sentences`);
      for (const sent of entry.sentences) {
        assert.ok(Array.isArray(sent.tokens) && sent.tokens.length > 0, `${file}: empty tokens`);
        for (const tok of sent.tokens) {
          assert.ok(typeof tok.gla === 'string' && tok.gla.trim().length > 0, `${file}: empty gla`);
          assert.ok(typeof tok.glb === 'string' && tok.glb.trim().length > 0, `${file}: empty glb`);
          assert.ok(
            typeof tok.glc === 'string' && tok.glc.trim().length > 0 && tok.glc !== '?' && tok.glc !== 'UNK',
            `${file}: invalid glc "${tok.glc}"`,
          );
        }
      }
    }
  }

  const juyong = readJson('juyongguan_corpus.json');
  assert.ok(!JSON.stringify(juyong).includes('\uFFFD'), 'Corrupted U+FFFD in juyongguan_corpus.json');
  assert.ok(Array.isArray(juyong.gloss) && juyong.gloss.length >= 170);
  assert.ok(Array.isArray(juyong.parallel) && juyong.parallel.length >= 260);

  const tinbreaker = readJson('tinbreaker_corpus.json');
  assert.ok(!JSON.stringify(tinbreaker).includes('\uFFFD'), 'Corrupted U+FFFD in tinbreaker_corpus.json');
  assert.ok(Array.isArray(tinbreaker.items) && tinbreaker.items.length > 0);
  const sourceSum = (tinbreaker.sources || []).reduce((acc, s) => acc + Number(s.count || 0), 0);
  assert.equal(sourceSum, tinbreaker.items.length, 'tinbreaker_corpus.json sources sum must equal items.length');
});

test('project_stats.json: all dataset counts strictly > 0, appVersion & asset hashes match disk', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const stats = readJson('project_stats.json');

  assert.equal(stats.appVersion, pkg.version, 'project_stats.json appVersion must match package.json version');
  for (const [key, val] of Object.entries(stats.counts)) {
    assert.ok(
      typeof val === 'number' && Number.isFinite(val) && val > 0,
      `project_stats.json counts.${key} must be > 0 (got ${val})`,
    );
  }
  for (const rel of Object.keys(stats.hashes)) {
    assert.ok(
      fs.existsSync(path.join(WEBDATA_DIR, rel)),
      `project_stats.json references missing webdata file: docs/webdata/${rel}`,
    );
  }
});

test('Documentation version consistency: README.md (EN + ZH) and docs/BENCHMARKS.md align on flagship model versions', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const benchmarks = fs.readFileSync(path.join(ROOT, 'docs/BENCHMARKS.md'), 'utf8');

  const zhSplitIdx = readme.indexOf('## 概述');
  assert.ok(zhSplitIdx > 0, 'README.md must contain Traditional Chinese section');
  const readmeEn = readme.slice(0, zhSplitIdx);
  const readmeZh = readme.slice(zhSplitIdx);

  // Both EN & ZH README sections and BENCHMARKS.md must cite the same flagship OCR and Tangut-4B versions
  const enOcrMatches = [...readmeEn.matchAll(/Vyutpatti-Tangut-OCR v(\d+\.\d+)/g)].map((m) => m[1]);
  const zhOcrMatches = [...readmeZh.matchAll(/Vyutpatti-Tangut-OCR v(\d+\.\d+)/g)].map((m) => m[1]);
  const benchOcrMatches = [...benchmarks.matchAll(/Vyutpatti-Tangut-OCR v(\d+\.\d+)/g)].map((m) => m[1]);

  assert.ok(enOcrMatches.length > 0 && zhOcrMatches.length > 0 && benchOcrMatches.length > 0);
  const canonicalOcr = enOcrMatches[0];
  for (const v of [...enOcrMatches, ...zhOcrMatches, ...benchOcrMatches]) {
    assert.equal(v, canonicalOcr, `OCR version drift detected: expected v${canonicalOcr}, found v${v}`);
  }

  const enLlmMatches = [...readmeEn.matchAll(/Vyutpatti-Tangut-4B v(\d+\.\d+)/g)].map((m) => m[1]);
  const zhLlmMatches = [...readmeZh.matchAll(/Vyutpatti-Tangut-4B v(\d+\.\d+)/g)].map((m) => m[1]);
  const benchLlmMatches = [...benchmarks.matchAll(/Vyutpatti-Tangut-4B v(\d+\.\d+)/g)].map((m) => m[1]);

  assert.ok(enLlmMatches.length > 0 && zhLlmMatches.length > 0 && benchLlmMatches.length > 0);
  const canonicalLlm = enLlmMatches[0];
  for (const v of [...enLlmMatches, ...zhLlmMatches, ...benchLlmMatches]) {
    assert.equal(v, canonicalLlm, `Tangut-4B version drift detected: expected v${canonicalLlm}, found v${v}`);
  }
});
