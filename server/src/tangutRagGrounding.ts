import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LeipzigSentence } from './corpusTypes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

const TANGUT_CHAR_RE = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}\u{16FE0}]/gu;
const REPEAT_MARK = '\u{16FE0}';

interface BuddhistEntry {
  t: string;
  gx?: string;
  zh?: string;
  tib?: string;
  skt?: string;
}

interface VerbEntry {
  a: string;
  b?: string;
  zh?: string;
  tr?: string;
  vol?: string;
  frame?: string;
}

interface CharEntry {
  gx?: string;
  zh?: string;
}

interface FewShotEntry {
  ex: string;
  zh: string;
  genre?: string;
  unigrams: Set<string>;
  bigrams: Set<string>;
}

interface GroundingIndex {
  gxByChar: Map<string, string>;
  charByGlyph: Map<string, CharEntry>;
  wordByForm: Map<string, string>;
  buddhistByForm: Map<string, BuddhistEntry>;
  verbByStem: Map<string, VerbEntry>;
  fewshotBank: FewShotEntry[];
  maxBuddhistLen: number;
  maxWordLen: number;
}

let cachedIndex: GroundingIndex | null | undefined;

function extractTangutChars(text: string): string[] {
  return Array.from(text.matchAll(TANGUT_CHAR_RE), (m) => m[0]);
}

function compactGloss(raw: string | undefined, maxLen = 22): string {
  const s = (raw || '')
    .replace(/\[\^\d+\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (s.length <= maxLen) return s;
  for (const sep of ['；', ';', '、', '，', ',']) {
    const idx = s.indexOf(sep, 4);
    if (idx >= 4 && idx <= maxLen) return s.slice(0, idx);
  }
  return s.slice(0, maxLen);
}

function resolveWebdataFile(filename: string): string | null {
  const candidates = [
    path.join(PROJECT_ROOT, 'docs', 'webdata', filename),
    path.join(PROJECT_ROOT, 'client', 'public', 'webdata', filename),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function loadGroundingIndex(): GroundingIndex | null {
  if (cachedIndex !== undefined) return cachedIndex;

  const gxByChar = new Map<string, string>();
  const charByGlyph = new Map<string, CharEntry>();
  const wordByForm = new Map<string, string>();
  const buddhistByForm = new Map<string, BuddhistEntry>();
  const verbByStem = new Map<string, VerbEntry>();
  const fewshotBank: FewShotEntry[] = [];
  let maxBuddhistLen = 0;
  let maxWordLen = 0;

  try {
    // 1. Characters + GX2024.11 (supports compact tuple [char, lfw, fc, gx, ghc, rhyme, hom, en, zh] & objects)
    const charsPath = resolveWebdataFile('tangut_chars.json');
    if (charsPath) {
      const raw = JSON.parse(fs.readFileSync(charsPath, 'utf-8'));
      if (Array.isArray(raw)) {
        for (const r of raw) {
          if (Array.isArray(r)) {
            const ch = String(r[0] || '').trim();
            const gx = String(r[3] || '').trim();
            const zh = String(r[8] || '').trim();
            if (ch) {
              if (gx) gxByChar.set(ch, gx);
              charByGlyph.set(ch, { gx, zh });
            }
          } else if (r && typeof r === 'object') {
            const rec = r as Record<string, unknown>;
            const ch = String(rec.tangut || rec.t || '').trim();
            const gx = String(rec.gx || rec.gx2024 || rec.pron || '').trim();
            const zh = String(rec.chinese || rec.zh || rec.g || '').trim();
            if (ch) {
              if (gx) gxByChar.set(ch, gx);
              charByGlyph.set(ch, { gx, zh });
            }
          }
        }
      } else if (raw && typeof raw === 'object') {
        for (const [ch, r] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
          if (!ch || !r || typeof r !== 'object') continue;
          const gx = String(r.gx || r.gx2024 || r.pron || '').trim();
          const zh = String(r.chinese || r.zh || r.g || '').trim();
          if (gx) gxByChar.set(ch, gx);
          charByGlyph.set(ch, { gx, zh });
        }
      }
    }

    // 2. Buddhist Lexicon (v2.3.0, 1,906 terms)
    const budPath = resolveWebdataFile('tangut_buddhist_lexicon.json');
    if (budPath) {
      const raw = JSON.parse(fs.readFileSync(budPath, 'utf-8'));
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.entries) ? raw.entries : [];
      for (const e of list) {
        const chars = extractTangutChars(String(e.t || e.tangut || ''));
        if (chars.length < 2) continue;
        const form = chars.join('');
        buddhistByForm.set(form, {
          t: form,
          gx: String(e.gx || '').trim(),
          zh: String(e.zh || '').trim(),
          tib: String(e.tib || '').trim(),
          skt: String(e.skt || '').trim(),
        });
        if (chars.length > maxBuddhistLen) maxBuddhistLen = chars.length;
      }
    }

    // 3. Compound Words (supports compact tuple [word, gx, ghc, en, zh] & objects)
    const wordsPath = resolveWebdataFile('tangut_words.json');
    if (wordsPath) {
      const raw = JSON.parse(fs.readFileSync(wordsPath, 'utf-8'));
      if (Array.isArray(raw)) {
        for (const r of raw) {
          const w = Array.isArray(r) ? String(r[0] || '') : String((r as Record<string, unknown>)?.tangut || (r as Record<string, unknown>)?.t || '');
          const zh = Array.isArray(r) ? String(r[4] || '').trim() : String((r as Record<string, unknown>)?.chinese || (r as Record<string, unknown>)?.zh || (r as Record<string, unknown>)?.g || '').trim();
          const chars = extractTangutChars(w);
          if (chars.length >= 2 && zh) {
            const form = chars.join('');
            wordByForm.set(form, zh);
            if (chars.length > maxWordLen) maxWordLen = chars.length;
          }
        }
      } else if (raw && typeof raw === 'object') {
        for (const [w, r] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
          const chars = extractTangutChars(w);
          if (chars.length < 2 || !r || typeof r !== 'object') continue;
          const form = chars.join('');
          const zh = String(r.chinese || r.zh || r.g || '').trim();
          if (zh) {
            wordByForm.set(form, zh);
            if (chars.length > maxWordLen) maxWordLen = chars.length;
          }
        }
      }
    }

    // 4. Tangut Verbinator (v3.2, 829 verbs)
    const verbPath = resolveWebdataFile('tangut_verb_dictionary.json');
    if (verbPath) {
      const raw = JSON.parse(fs.readFileSync(verbPath, 'utf-8'));
      const list = Array.isArray(raw) ? raw : Array.isArray(raw?.entries) ? raw.entries : [];
      for (const e of list) {
        const a = extractTangutChars(String(e.a || '')).join('');
        const b = extractTangutChars(String(e.b || '')).join('');
        if (!a) continue;
        const info: VerbEntry = {
          a,
          b: b || undefined,
          zh: String(e.zh || '').trim(),
          tr: String(e.tr || '').trim(),
          vol: String(e.vol || '').trim(),
          frame: String(e.frame || '').trim(),
        };
        verbByStem.set(a, info);
        if (b && !verbByStem.has(b)) verbByStem.set(b, info);
      }
    }

    // 5. Verified Public-Domain Buddhist Parallel Few-Shot Bank (780 sentences)
    const fsPath = resolveWebdataFile('tangut_buddhist_fewshot_bank.json');
    if (fsPath) {
      const raw = JSON.parse(fs.readFileSync(fsPath, 'utf-8'));
      const list = Array.isArray(raw) ? raw : [];
      for (const item of list) {
        const seqChars = extractTangutChars(String(item.ex || item.tangut || ''));
        const zh = String(item.zh || item.ft || '').trim();
        if (seqChars.length < 5 || !zh) continue;
        const ex = seqChars.join('');
        const unigrams = new Set<string>(seqChars);
        const bigrams = new Set<string>();
        for (let i = 0; i < seqChars.length - 1; i += 1) {
          bigrams.add(seqChars[i] + seqChars[i + 1]);
        }
        fewshotBank.push({
          ex,
          zh,
          genre: String(item.genre || '').trim() || undefined,
          unigrams,
          bigrams,
        });
      }
    }

    if (gxByChar.size === 0 && buddhistByForm.size === 0) {
      cachedIndex = null;
      return null;
    }

    cachedIndex = {
      gxByChar,
      charByGlyph,
      wordByForm,
      buddhistByForm,
      verbByStem,
      fewshotBank,
      maxBuddhistLen: Math.min(maxBuddhistLen, 8),
      maxWordLen: Math.min(maxWordLen, 6),
    };
    return cachedIndex;
  } catch {
    cachedIndex = null;
    return null;
  }
}

function retrieveSimilarBuddhistExamples(
  chars: string[],
  bank: FewShotEntry[],
  topK = 2,
  minScore = 0.14
): FewShotEntry[] {
  if (bank.length === 0 || chars.length < 4) return [];
  const query = chars.join('');
  const qUni = new Set<string>(chars);
  const qBi = new Set<string>();
  for (let i = 0; i < chars.length - 1; i += 1) {
    qBi.add(chars[i] + chars[i + 1]);
  }
  const scored: Array<{ score: number; item: FewShotEntry }> = [];
  for (const item of bank) {
    if (item.ex === query || item.ex.includes(query) || query.includes(item.ex)) continue;
    let uniInter = 0;
    for (const ch of qUni) {
      if (item.unigrams.has(ch)) uniInter += 1;
    }
    if (uniInter < 2) continue;
    const uniJacc = uniInter / Math.max(1, qUni.size + item.unigrams.size - uniInter);
    let biInter = 0;
    for (const bg of qBi) {
      if (item.bigrams.has(bg)) biInter += 1;
    }
    const biJacc = qBi.size > 0 && item.bigrams.size > 0
      ? biInter / Math.max(1, qBi.size + item.bigrams.size - biInter)
      : 0;
    const score = 0.45 * uniJacc + 0.55 * biJacc;
    if (score >= minScore) {
      scored.push({ score, item });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map((s) => s.item);
}

/**
 * Build a deterministic `[詞典與佛學參考卡片]` block for Tangut prompts (Buddhist terms,
 * few-shot similar Buddhist examples, compounds, verb Stem A/B + valency frames, and
 * per-character GX2024.11 phonology).
 */
export function buildTangutRagCard(text: string, maxCardChars = 1400): string {
  const idx = loadGroundingIndex();
  if (!idx) return '';
  const chars = extractTangutChars(text);
  if (chars.length === 0) return '';

  const n = chars.length;
  const covered = Array.from<boolean>({ length: n }).fill(false);
  const budHits: BuddhistEntry[] = [];
  const seenBud = new Set<string>();

  // Pass 1: longest-match Buddhist terms
  let i = 0;
  while (i < n) {
    let matched = false;
    for (let len = Math.min(idx.maxBuddhistLen, n - i); len >= 2; len -= 1) {
      const sub = chars.slice(i, i + len).join('');
      const hit = idx.buddhistByForm.get(sub);
      if (hit) {
        if (!seenBud.has(sub)) {
          seenBud.add(sub);
          budHits.push(hit);
        }
        for (let k = i; k < i + len; k += 1) covered[k] = true;
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) i += 1;
  }

  // Pass 2: longest-match general compounds on uncovered spans
  const wordHits: Array<{ form: string; zh: string }> = [];
  const seenWord = new Set<string>();
  i = 0;
  while (i < n) {
    if (covered[i]) {
      i += 1;
      continue;
    }
    let matched = false;
    for (let len = Math.min(idx.maxWordLen, n - i); len >= 2; len -= 1) {
      let overlap = false;
      for (let k = i; k < i + len; k += 1) {
        if (covered[k]) {
          overlap = true;
          break;
        }
      }
      if (overlap) continue;
      const sub = chars.slice(i, i + len).join('');
      const zh = idx.wordByForm.get(sub);
      if (zh) {
        if (!seenWord.has(sub) && !seenBud.has(sub)) {
          seenWord.add(sub);
          wordHits.push({ form: sub, zh });
        }
        for (let k = i; k < i + len; k += 1) covered[k] = true;
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) i += 1;
  }

  const lines: string[] = ['[詞典與佛學參考卡片]'];

  if (budHits.length > 0) {
    const items = budHits.slice(0, 10).map((b) => {
      const extra: string[] = [];
      if (b.tib) extra.push(`藏:${b.tib.slice(0, 28)}`);
      if (b.skt) extra.push(`梵:${b.skt.slice(0, 28)}`);
      const ext = extra.length > 0 ? `（${extra.join('；')}）` : '';
      const gx = b.gx ? `[${b.gx}]` : '';
      return `${b.t}${gx}=${compactGloss(b.zh, 26)}${ext}`;
    });
    lines.push(`• 佛學專名：${items.join('｜')}`);
  }

  const similarExamples = retrieveSimilarBuddhistExamples(chars, idx.fewshotBank, 2, 0.14);
  if (similarExamples.length > 0) {
    const fsItems = similarExamples.map(
      (s) => `「${s.ex.slice(0, 34)}」→「${s.zh.slice(0, 46)}」`
    );
    lines.push(`• 相似佛典例句：${fsItems.join('｜')}`);
  }

  if (wordHits.length > 0) {
    const items = wordHits.slice(0, 8).map((w) => `${w.form}=${compactGloss(w.zh, 18)}`);
    lines.push(`• 複詞對照：${items.join('｜')}`);
  }

  const seenVerb = new Set<string>();
  const verbItems: string[] = [];
  for (const ch of chars) {
    if (seenVerb.has(ch)) continue;
    const v = idx.verbByStem.get(ch);
    if (!v) continue;
    seenVerb.add(ch);
    const stemNote = v.b ? `A/B:${v.a}/${v.b}` : `單幹:${v.a}`;
    const bits = [stemNote, v.tr, v.vol, v.frame].filter(Boolean).join(',');
    verbItems.push(`${ch}(${compactGloss(v.zh, 12)}; ${bits})`);
    if (verbItems.length >= 6) break;
  }
  if (verbItems.length > 0) {
    lines.push(`• 動詞語法：${verbItems.join('｜')}`);
  }

  const usedLen = lines.reduce((acc, l) => acc + l.length + 1, 0);
  const charBudget = Math.max(120, maxCardChars - usedLen);
  const seenChar = new Set<string>();
  const charItems: string[] = [];
  let curCharLen = '• 單字擬音：'.length;
  for (const ch of chars) {
    if (ch === REPEAT_MARK || seenChar.has(ch)) continue;
    seenChar.add(ch);
    const gx = idx.gxByChar.get(ch);
    const czh = compactGloss(idx.charByGlyph.get(ch)?.zh, 10);
    if (gx) {
      const item = czh ? `${ch}:${gx}(${czh})` : `${ch}:${gx}`;
      if (curCharLen + item.length + 1 > charBudget && charItems.length >= 4) break;
      charItems.push(item);
      curCharLen += item.length + 1;
    }
    if (charItems.length >= 44) break;
  }
  if (charItems.length > 0) {
    lines.push(`• 單字擬音：${charItems.join(' ')}`);
  }

  lines.push('[/詞典與佛學參考卡片]');
  return lines.length > 2 ? lines.join('\n') : '';
}

/**
 * Deterministically verify & repair `\\glb` GX2024.11 readings on parsed Tangut Leipzig
 * sentences while preserving V4 morpheme boundary delimiters (`-`, `=`, `~`, `.`).
 */
export function repairTangutGlbDeterministic(sentences: LeipzigSentence[]): {
  sentences: LeipzigSentence[];
  repairedTokens: number;
} {
  const idx = loadGroundingIndex();
  if (!idx || idx.gxByChar.size === 0 || sentences.length === 0) {
    return { sentences, repairedTokens: 0 };
  }

  let repairedTokens = 0;
  const next = sentences.map((sent) => {
    const tokens = (sent.tokens || []).map((tok) => {
      const tchars = extractTangutChars(tok.gla || '');
      if (tchars.length === 0) return tok;
      const expected: string[] = [];
      for (let i = 0; i < tchars.length; i += 1) {
        const ch = tchars[i];
        const g =
          ch === REPEAT_MARK && i > 0
            ? idx.gxByChar.get(tchars[i - 1])
            : idx.gxByChar.get(ch);
        if (!g) return tok;
        expected.push(g);
      }
      const trimmedGlb = (tok.glb || '').replace(/^[-=~.]+|[-=~.]+$/g, '');
      const seps = trimmedGlb.match(/[-=~.]+/g) || [];
      let rebuilt = expected[0];
      if (seps.length === expected.length - 1) {
        for (let i = 0; i < seps.length; i += 1) {
          rebuilt += seps[i] + expected[i + 1];
        }
      } else {
        rebuilt = expected.join('.');
      }
      if (rebuilt !== tok.glb) {
        repairedTokens += 1;
        return { ...tok, glb: rebuilt };
      }
      return tok;
    });
    return { ...sent, tokens };
  });

  return { sentences: next, repairedTokens };
}
