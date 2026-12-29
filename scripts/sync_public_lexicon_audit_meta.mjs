#!/usr/bin/env node
/**
 * Syncs strictly sanitized, neutral academic verification metadata (`status`, `statusCounts`,
 * `freqBasis`, `auditMethodology`, `withExample`, and public-corpus witness tags) into:
 *   - docs/webdata/tangut_buddhist_lexicon.json
 *   - docs/webdata/tangut_verb_dictionary.json
 *
 * PRIVACY GUARANTEE:
 *   Even when local private provenance overlays exist in `<Vyutpatti-Library>/`, this script
 *   exports ONLY the 3-tier neutral status token (`verified` | `scholarly` | `draft`).
 *   It NEVER copies private scholar names, unpublished thesis/paper titles, reading-group names,
 *   local file paths, or private examples into any Git-tracked JSON file.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const WEBDATA_DIR = path.join(REPO_ROOT, 'docs/webdata');

const BUDDHIST_PATH = path.join(WEBDATA_DIR, 'tangut_buddhist_lexicon.json');
const VERB_PATH = path.join(WEBDATA_DIR, 'tangut_verb_dictionary.json');

const VALID_STATUSES = new Set(['verified', 'scholarly', 'draft']);

const BUDDHIST_FREQ_BASIS = {
  zh: '公開詞頻（freq）統計自公開西夏語佛典與多語平行語料庫（居庸關石刻、公開佛經譯本與對譯詞彙表）；桌面版可另於本機掛載私有書庫考據疊層，不將未刊文獻寫入公開庫。',
  en: 'Public frequency (freq) reflects occurrences across open Tangut Buddhist texts and public parallel corpora; the local desktop edition optionally overlays local-only provenance counts outside Git.',
};

const BUDDHIST_AUDIT_METHODOLOGY = {
  zh: '三級中性審定分層：verified（經多語平行對勘或人工審定核校）、scholarly（具公開文獻引證或研究詞表支撐）、draft（語料初步收錄，待進一步對勘）。',
  en: 'Neutral 3-tier verification: verified (parallel-collated or manually verified), scholarly (attested in open philological sources/glossaries), draft (corpus candidate pending further collation).',
};

const VERB_FREQ_BASIS = {
  zh: '公開詞頻（freq）統計自西夏語公開語料庫（《居庸關》《類林》《碎金》《俄藏15冊》及公版佛經／世俗譯本之動詞詞幹出現次數）；桌面版另可掛載本機私有考據疊層以核對 ΣA／ΣB 雙幹命中與出處。',
  en: 'Public frequency (freq) tallies verb-stem occurrences across public Tangut corpora (Juyongguan, Leilin, Suijin, and open Buddhist/secular texts); the local desktop edition optionally overlays local-only Stem-A/B provenance outside Git.',
};

const VERB_AUDIT_METHODOLOGY = {
  zh: '三級中性審定分層：verified（核心精校動詞或經平行對勘／人工審定確認詞幹與格框）、scholarly（具公開詞幹交替／趨向彈性／藏文對照／語法註記或公開語料書證）、draft（語料自動抽取初稿，待進一步精校）。',
  en: 'Neutral 3-tier verification: verified (expert-curated core verb or parallel/manually verified stem & frame), scholarly (attested stem alternation, directional flexibility, Tibetan cognate, or corpus witness), draft (corpus candidate pending curation).',
};

function resolveLocalDataDir() {
  if (process.env.VYUTPATTI_DATA_DIR && fs.existsSync(process.env.VYUTPATTI_DATA_DIR)) {
    return process.env.VYUTPATTI_DATA_DIR;
  }
  const pointerPath = path.join(REPO_ROOT, '.vyutpatti_data_dir.json');
  if (fs.existsSync(pointerPath)) {
    try {
      const cfg = JSON.parse(fs.readFileSync(pointerPath, 'utf8'));
      if (cfg && typeof cfg.dataDir === 'string' && fs.existsSync(cfg.dataDir)) {
        return cfg.dataDir;
      }
    } catch {
      // ignore
    }
  }
  const home = process.env.HOME || process.env.USERPROFILE || '';
  const fallback = path.join(home, 'Documents', 'Vyutpatti-Library');
  if (fs.existsSync(fallback)) return fallback;
  return null;
}

function readLocalOverlayStatuses(dataDir, filename) {
  const map = new Map();
  if (!dataDir) return map;
  const full = path.join(dataDir, filename);
  if (!fs.existsSync(full)) return map;
  try {
    const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
    for (const [k, v] of Object.entries(parsed?.entries || {})) {
      if (v && VALID_STATUSES.has(v.status)) {
        map.set(k, v.status);
      }
    }
  } catch {
    // ignore unreadable local overlay
  }
  return map;
}

/**
 * Loads ONLY public bundled corpora under `docs/webdata/` so Verbinator example sentences
 * (`ex.tangut`) can be matched to verifiable public-domain classic witness names.
 */
function loadPublicCorpusWitnessIndex() {
  const witnesses = [];

  const addBlob = (label, texts) => {
    const joined = texts.map((x) => normalizeTangutSeq(x)).filter(Boolean).join('|');
    if (joined.length > 0) witnesses.push({ label, blob: joined });
  };

  // 1. Juyongguan Inscription (1345 CE, public monument)
  const jygPath = path.join(WEBDATA_DIR, 'juyongguan_corpus.json');
  if (fs.existsSync(jygPath)) {
    try {
      const j = JSON.parse(fs.readFileSync(jygPath, 'utf8'));
      const lines = [];
      for (const e of j.glossEntries || []) {
        if (e.textSnippet) lines.push(e.textSnippet);
        for (const s of e.sentences || []) if (s.ex) lines.push(s.ex);
      }
      for (const u of j.parallelEdition?.units || []) {
        const w = u.witnesses?.tangut;
        if (typeof w === 'string') lines.push(w);
        else if (w && w.text) lines.push(w.text);
      }
      addBlob('《居庸關石刻》', lines);
    } catch {
      // ignore
    }
  }

  // 2. Public ancient book editions under docs/webdata/
  const ancientBooks = [
    ['leilin_ancient_book.json', '《類林》西夏譯本'],
    ['suijin_ancient_book.json', '《碎金》西夏譯本'],
    ['ezang15_ancient_book.json', '《俄藏黑水城文獻》第15冊《大般若波羅蜜多經》'],
  ];
  for (const [file, label] of ancientBooks) {
    const full = path.join(WEBDATA_DIR, file);
    if (!fs.existsSync(full)) continue;
    try {
      const b = JSON.parse(fs.readFileSync(full, 'utf8'));
      const lines = [];
      for (const f of b.folios || []) {
        for (const c of [...(f.rightHalf || []), ...(f.leftHalf || [])]) {
          if (c.text) lines.push(c.text);
        }
      }
      addBlob(label, lines);
    } catch {
      // ignore
    }
  }

  // 3. Public Tinbreaker corpus (Dragon King Sūtra, Leilin, Lotus Heart Sūtra, Wanbingsan, Suijin)
  const tbPath = path.join(WEBDATA_DIR, 'tinbreaker_corpus.json');
  if (fs.existsSync(tbPath)) {
    try {
      const tb = JSON.parse(fs.readFileSync(tbPath, 'utf8'));
      const srcNames = new Map((tb.sources || []).map((s) => [s.id, s.zh || s.en || s.id]));
      const byText = new Map();
      for (const row of tb.items || tb.entries || []) {
        const txt = row.ex || row.tangut || row.text || '';
        if (!txt) continue;
        const label = srcNames.get(row.g) || row.source || row.book || '公開西夏語料';
        let arr = byText.get(label);
        if (!arr) {
          arr = [];
          byText.set(label, arr);
        }
        arr.push(txt);
      }
      for (const [src, arr] of byText.entries()) {
        addBlob(src, arr);
      }
    } catch {
      // ignore
    }
  }

  return witnesses;
}

function normalizeTangutSeq(s) {
  return String(s || '').replace(/[^\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/gu, '');
}

function matchPublicWitness(exTangut, note, witnesses) {
  const norm = normalizeTangutSeq(exTangut);
  if (norm.length >= 4) {
    const probe = norm.slice(0, Math.min(norm.length, 10));
    for (const w of witnesses) {
      if (w.blob.includes(probe)) return w.label;
    }
  }
  // Safe public classic titles explicitly cited in the entry's own public philological note
  const PUBLIC_CLASSIC_RE =
    /(《(?:類林|孫子兵法|孝經|貞觀政要|十二國|碎金|番漢合時掌中珠|文海|同音|妙法蓮華經|金光明最勝王經|經律異相|華嚴經|大般若波羅蜜多經|居庸關[^》]*|維摩詰所說經|聖立義海|天盛改舊新定律令)》)/;
  if (note) {
    const m = String(note).match(PUBLIC_CLASSIC_RE);
    if (m) return m[1];
  }
  return '';
}

function sanitizePublicString(s) {
  if (typeof s !== 'string') return s;
  return s.trim();
}

function syncBuddhistLexicon(localStatuses) {
  const doc = JSON.parse(fs.readFileSync(BUDDHIST_PATH, 'utf8'));
  const statusCounts = { verified: 0, scholarly: 0, draft: 0 };
  let withExample = 0;

  for (const e of doc.entries) {
    if (Array.isArray(e.src)) {
      e.src = Array.from(new Set(e.src.map((s) => sanitizePublicString(s)).filter(Boolean)));
    }
    if (e.note) e.note = sanitizePublicString(e.note);
    if (e.ex && e.ex.source) e.ex.source = sanitizePublicString(e.ex.source);

    let status = localStatuses.get(e.t);
    if (!VALID_STATUSES.has(status)) {
      if (VALID_STATUSES.has(e.status)) {
        status = e.status;
      } else if (e.st === 'bilingual-pair' || (e.ex && e.ex.tangut && (e.tib || e.skt))) {
        status = 'verified';
      } else if ((Array.isArray(e.src) && e.src.length > 0) || e.tib || e.skt || e.note) {
        status = 'scholarly';
      } else {
        status = 'draft';
      }
    }
    e.status = status;
    statusCounts[status]++;
    if (e.ex && e.ex.tangut) withExample++;
  }

  doc.withExample = withExample;
  doc.statusCounts = statusCounts;
  doc.freqBasis = BUDDHIST_FREQ_BASIS;
  doc.auditMethodology = BUDDHIST_AUDIT_METHODOLOGY;

  fs.writeFileSync(BUDDHIST_PATH, JSON.stringify(doc), 'utf8');
  return { total: doc.entries.length, statusCounts, withExample };
}

function syncVerbDictionary(localStatuses, witnesses) {
  const doc = JSON.parse(fs.readFileSync(VERB_PATH, 'utf8'));
  const statusCounts = { verified: 0, scholarly: 0, draft: 0 };
  let withExample = 0;
  let withPublicWitness = 0;

  for (const e of doc.entries) {
    if (e.note) e.note = sanitizePublicString(e.note);
    if (e.dirNote) e.dirNote = sanitizePublicString(e.dirNote);
    if (Array.isArray(e.src)) {
      e.src = Array.from(new Set(e.src.map((s) => sanitizePublicString(s)).filter(Boolean)));
    }
    // Public witness attribution for Verbinator examples (strictly public classics only)
    if (e.ex && e.ex.tangut) {
      withExample++;
      if (!e.ex.source || !String(e.ex.source).trim()) {
        const matched = matchPublicWitness(e.ex.tangut, e.note, witnesses);
        if (matched) {
          e.ex.source = matched;
        }
      }
      if (e.ex.source) {
        e.ex.source = sanitizePublicString(e.ex.source);
      }
      if (e.ex.source && String(e.ex.source).trim()) {
        withPublicWitness++;
      }
    }

    let status = localStatuses.get(e.a);
    if (!VALID_STATUSES.has(status)) {
      if (VALID_STATUSES.has(e.status)) {
        status = e.status;
      } else if (e.curated) {
        status = 'verified';
      } else if (e.b || e.dirFlex || e.tplSlot || e.tib || e.note || (e.ex && e.ex.source)) {
        status = 'scholarly';
      } else {
        status = 'draft';
      }
    }
    // Curated core verbs are always at least verified
    if (e.curated && status !== 'verified') {
      status = 'verified';
    }
    e.status = status;
    statusCounts[status]++;
  }

  doc.withExample = withExample;
  doc.withPublicWitness = withPublicWitness;
  doc.statusCounts = statusCounts;
  doc.freqBasis = VERB_FREQ_BASIS;
  doc.auditMethodology = VERB_AUDIT_METHODOLOGY;

  fs.writeFileSync(VERB_PATH, JSON.stringify(doc), 'utf8');
  return { total: doc.entries.length, statusCounts, withExample, withPublicWitness };
}

function main() {
  const dataDir = resolveLocalDataDir();
  const buddhistStatuses = readLocalOverlayStatuses(dataDir, 'buddhist_lexicon_private_provenance.json');
  const verbStatuses = readLocalOverlayStatuses(dataDir, 'verb_dictionary_private_provenance.json');
  const witnesses = loadPublicCorpusWitnessIndex();

  const bStats = syncBuddhistLexicon(buddhistStatuses);
  const vStats = syncVerbDictionary(verbStatuses, witnesses);

  console.log(
    `✅ Synced public Buddhist Lexicon audit metadata: total=${bStats.total}, status=${JSON.stringify(bStats.statusCounts)}, withExample=${bStats.withExample} (overlay=${buddhistStatuses.size > 0 ? 'neutral-status-only' : 'public-fallback'})`,
  );
  console.log(
    `✅ Synced public Verbinator audit metadata: total=${vStats.total}, status=${JSON.stringify(vStats.statusCounts)}, withExample=${vStats.withExample}, withPublicWitness=${vStats.withPublicWitness} (overlay=${verbStatuses.size > 0 ? 'neutral-status-only' : 'public-fallback'})`,
  );
}

main();
