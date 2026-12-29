#!/usr/bin/env node
/**
 * Automated schema & integrity validator for all core Tangut dictionary & corpus datasets
 * under `docs/webdata/`. Run via `npm run check-dicts` and enforced in GitHub Actions CI.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEBDATA_DIR = path.resolve(__dirname, '../docs/webdata');

const VALID_BUDDHIST_CATS = new Set([
  'tantra',
  'madhyamaka',
  'pramana',
  'yogacara',
  'vinaya',
  'meditation',
  'terms',
  'texts',
  'common',
]);
const VALID_BUDDHIST_STYLES = new Set([
  'bilingual-pair',
  'tibetan-calque',
  'sinitic-loan',
  'general',
]);
const VALID_LEXICON_STATUSES = new Set(['verified', 'scholarly', 'draft']);
const TANGUT_RE = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u;
// Strict grammatical-clitic boundary guard for Buddhist Lexicon headwords:
// Prevents re-introducing TOP 𗫂 (except phonetic 'dya' in 𗢪𗫂𘊹𘃜𘃸𗶴 Vidyākarasiṃha),
// trailing QUOT/EXCLAM/INS/GEN/TIME/INDF clitics, leading clitics/DEM, or 1-char raw dumps.
const BUDDHIST_TOP_ALLOWLIST = new Set(['𗢪𗫂𘊹𘃜𘃸𗶴']);
const BUDDHIST_TRAILING_CLITICS = new Set(['𗫂', '𘘣', '𘘥', '𘃞', '𗳒', '𗗙', '𘅍', '𗖌']);
const BUDDHIST_LEADING_CLITICS = new Set(['𗫂', '𗗙', '𗳒', '𘃞', '𘘣', '𘘥', '𗖀']);

const errors = [];

function fail(msg) {
  errors.push(msg);
}

function readJson(relPath) {
  const full = path.join(WEBDATA_DIR, relPath);
  if (!fs.existsSync(full)) {
    fail(`Missing required dataset: docs/webdata/${relPath}`);
    return null;
  }
  try {
    if (relPath.endsWith('.gz')) {
      return JSON.parse(zlib.gunzipSync(fs.readFileSync(full)).toString('utf8'));
    }
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    fail(`Invalid JSON in docs/webdata/${relPath}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function validateBuddhistLexicon() {
  const doc = readJson('tangut_buddhist_lexicon.json');
  if (!doc) return;
  if (!Array.isArray(doc.entries) || doc.entries.length === 0) {
    fail('tangut_buddhist_lexicon.json: entries must be a non-empty array');
    return;
  }
  if (doc.totalEntries !== doc.entries.length) {
    fail(
      `tangut_buddhist_lexicon.json: totalEntries (${doc.totalEntries}) !== entries.length (${doc.entries.length})`,
    );
  }
  const seen = new Set();
  let withTib = 0;
  let withSkt = 0;
  const statusCounts = { verified: 0, scholarly: 0, draft: 0 };
  for (let i = 0; i < doc.entries.length; i++) {
    const e = doc.entries[i];
    if (!e || typeof e.t !== 'string' || !TANGUT_RE.test(e.t)) {
      fail(`tangut_buddhist_lexicon.json[${i}]: invalid Tangut headword`);
      continue;
    }
    const chars = Array.from(e.t);
    if (chars.length < 2) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: 1-char entry belongs in tangut_philology_ext.json.gz, not Buddhist compound lexicon`);
    }
    if (chars.includes('𗫂') && !BUDDHIST_TOP_ALLOWLIST.has(e.t)) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: disallowed topic marker 𗫂 (=TOP) in lexical headword`);
    }
    if (BUDDHIST_TRAILING_CLITICS.has(chars[chars.length - 1])) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: disallowed trailing grammatical clitic "${chars[chars.length - 1]}"`);
    }
    if (BUDDHIST_LEADING_CLITICS.has(chars[0])) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: disallowed leading grammatical clitic "${chars[0]}"`);
    }
    if (seen.has(e.t)) {
      fail(`tangut_buddhist_lexicon.json: duplicate headword ${e.t}`);
    }
    seen.add(e.t);
    if (typeof e.zh !== 'string' || !e.zh.trim()) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: missing zh gloss`);
    }
    if (!VALID_BUDDHIST_CATS.has(e.cat)) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: invalid cat "${e.cat}"`);
    }
    if (!VALID_BUDDHIST_STYLES.has(e.st)) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: invalid st "${e.st}"`);
    }
    if (!VALID_LEXICON_STATUSES.has(e.status)) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: invalid status "${e.status}"`);
    } else {
      statusCounts[e.status]++;
    }
    if (typeof e.freq !== 'number' || !Number.isFinite(e.freq) || e.freq < 0) {
      fail(`tangut_buddhist_lexicon.json[${e.t}]: invalid freq`);
    }
    if (e.ex !== undefined) {
      if (Array.isArray(e.ex) || typeof e.ex !== 'object' || !e.ex || typeof e.ex.tangut !== 'string' || !e.ex.tangut.trim()) {
        fail(`tangut_buddhist_lexicon.json[${e.t}]: malformed ex field`);
      } else if (typeof e.ex.chinese === 'string' && /[ \t]{3,}/.test(e.ex.chinese)) {
        fail(`tangut_buddhist_lexicon.json[${e.t}]: multi-space alignment noise in ex.chinese`);
      }
    }
    if (typeof e.tib === 'string' && e.tib.trim()) withTib++;
    if (typeof e.skt === 'string' && e.skt.trim()) withSkt++;
  }
  if (doc.withTibetan !== withTib) {
    fail(`tangut_buddhist_lexicon.json: withTibetan (${doc.withTibetan}) !== actual (${withTib})`);
  }
  if (doc.withSanskrit !== withSkt) {
    fail(`tangut_buddhist_lexicon.json: withSanskrit (${doc.withSanskrit}) !== actual (${withSkt})`);
  }
  if (!doc.freqBasis || typeof doc.freqBasis.zh !== 'string' || !doc.freqBasis.zh.trim()) {
    fail('tangut_buddhist_lexicon.json: missing top-level freqBasis.zh');
  }
  if (
    !doc.statusCounts ||
    doc.statusCounts.verified !== statusCounts.verified ||
    doc.statusCounts.scholarly !== statusCounts.scholarly ||
    doc.statusCounts.draft !== statusCounts.draft
  ) {
    fail('tangut_buddhist_lexicon.json: statusCounts mismatch');
  }
}

function validateVerbDict() {
  const doc = readJson('tangut_verb_dictionary.json');
  if (!doc) return;
  if (!Array.isArray(doc.entries) || doc.entries.length === 0) {
    fail('tangut_verb_dictionary.json: entries must be a non-empty array');
    return;
  }
  const seen = new Set();
  const statusCounts = { verified: 0, scholarly: 0, draft: 0 };
  for (let i = 0; i < doc.entries.length; i++) {
    const e = doc.entries[i];
    if (!e || typeof e.a !== 'string' || !TANGUT_RE.test(e.a)) {
      fail(`tangut_verb_dictionary.json[${i}]: invalid Stem-A Tangut glyph`);
      continue;
    }
    if (seen.has(e.a)) {
      fail(`tangut_verb_dictionary.json: duplicate Stem-A key ${e.a}`);
    }
    seen.add(e.a);
    if (typeof e.zh !== 'string' || !e.zh.trim()) {
      fail(`tangut_verb_dictionary.json[${e.a}]: missing zh gloss`);
    }
    if (!VALID_LEXICON_STATUSES.has(e.status)) {
      fail(`tangut_verb_dictionary.json[${e.a}]: invalid status "${e.status}"`);
    } else {
      statusCounts[e.status]++;
    }
    if (e.ex !== undefined) {
      if (Array.isArray(e.ex) || typeof e.ex !== 'object' || !e.ex || typeof e.ex.tangut !== 'string' || !e.ex.tangut.trim()) {
        fail(`tangut_verb_dictionary.json[${e.a}]: malformed ex field (must be object with tangut, not array)`);
      } else if (typeof e.ex.chinese === 'string' && /[ \t]{3,}/.test(e.ex.chinese)) {
        fail(`tangut_verb_dictionary.json[${e.a}]: multi-space alignment noise in ex.chinese`);
      }
    }
  }
  if (!doc.freqBasis || typeof doc.freqBasis.zh !== 'string' || !doc.freqBasis.zh.trim()) {
    fail('tangut_verb_dictionary.json: missing top-level freqBasis.zh');
  }
  if (
    !doc.statusCounts ||
    doc.statusCounts.verified !== statusCounts.verified ||
    doc.statusCounts.scholarly !== statusCounts.scholarly ||
    doc.statusCounts.draft !== statusCounts.draft
  ) {
    fail('tangut_verb_dictionary.json: statusCounts mismatch');
  }
}

function validateCoreArrays() {
  const chars = readJson('tangut_chars.json');
  if (chars) {
    if (!Array.isArray(chars) || chars.length < 6000) {
      fail(`tangut_chars.json: expected >= 6000 rows, got ${Array.isArray(chars) ? chars.length : 'non-array'}`);
    }
  }

  const words = readJson('tangut_words.json');
  if (words) {
    if (!Array.isArray(words) || words.length < 15000) {
      fail(`tangut_words.json: expected >= 15000 rows, got ${Array.isArray(words) ? words.length : 'non-array'}`);
    }
  }

  const han = readJson('han_index.json');
  if (han) {
    if (!Array.isArray(han) || han.length < 20000) {
      fail(`han_index.json: expected >= 20000 rows, got ${Array.isArray(han) ? han.length : 'non-array'}`);
    }
  }

  const radicals = readJson('tangut_radicals.json');
  if (radicals && (!Array.isArray(radicals) || radicals.length < 700)) {
    fail('tangut_radicals.json: expected >= 700 radical tuples');
  }

  const wenhai = readJson('wenhai_index.json');
  if (wenhai && (!Array.isArray(wenhai.entries) || wenhai.entries.length < 3000)) {
    fail('wenhai_index.json: expected >= 3000 entries');
  }

  const catalog = readJson('tangut_catalog_2024.json');
  if (catalog && (!Array.isArray(catalog.entries) || catalog.entries.length < 19000)) {
    fail('tangut_catalog_2024.json: expected >= 19000 entries');
  }

  const jy = readJson('juyongguan_corpus.json');
  if (jy && (!Array.isArray(jy.gloss) || jy.gloss.length < 150)) {
    fail('juyongguan_corpus.json: expected >= 150 gloss entries');
  }
}

validateBuddhistLexicon();
validateVerbDict();
validateCoreArrays();

if (errors.length > 0) {
  console.error(`❌ Webdata schema validation failed (${errors.length} issue(s)):`);
  for (const e of errors.slice(0, 30)) console.error(`  - ${e}`);
  process.exit(1);
}

console.log('✅ All core Tangut dictionary & corpus schemas passed validation!');
