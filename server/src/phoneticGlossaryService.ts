import { randomUUID } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { resolveApiKey } from './storage.js';
import type {
  AppLanguage,
  DocumentRecord,
  PhoneticGlossaryCategory,
  PhoneticGlossaryEntry,
} from './types.js';
import { recordUsage } from './usageService.js';

/**
 * Normalize straight apostrophes to HMST curly apostrophe ’ (U+2019),
 * preserve Tibetan `g.y` / `g.Y` dot, and collapse redundant whitespace.
 */
export function normalizeHmstWylieRaw(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^\*+|\*+$/g, '')
    .replace(/['‘ʼ`´]/g, '’')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Format a Wylie string according to HMST (Hamburg Manual of Style for Tibetology):
 * - proper_noun: Roman (NO italics), hyphenated syllables, root letter (ming gzhi) capitalized
 *   e.g., mKhan-po dBang-phyug-bsod-nams, rNying-ma, Sa-skya
 * - title: Markdown italics (*...*), space-separated, first syllable root letter capitalized
 *   e.g., *g.Ya’ sel*, *bKa’ ’gyur*, *bsTan ’gyur*
 * - term: Markdown italics (*...*), space-separated, all lowercase
 *   e.g., *bla ma*, *gter ma*, *snang sog gong gsum zhes pa ma gtogs*
 */
export function formatWylieHmst(
  wylie: string,
  category: PhoneticGlossaryCategory,
): { plain: string; markdown: string } {
  const cleaned = normalizeHmstWylieRaw(wylie);
  if (!cleaned) return { plain: '', markdown: '' };

  if (category === 'proper_noun') {
    return { plain: cleaned, markdown: cleaned };
  }

  if (category === 'term') {
    const lower = cleaned.toLowerCase();
    return { plain: lower, markdown: `*${lower}*` };
  }

  // title: italicized, space-separated (keep g.Y / root letter capitalization intact)
  return { plain: cleaned, markdown: `*${cleaned}*` };
}

/**
 * Heuristic check: does a Latin string look like genuine Tibetan Wylie transliteration
 * (rather than an English/German/French word or phonetic transcription)?
 */
export function looksLikeTibetanWylie(text: string): boolean {
  const s = normalizeHmstWylieRaw(text);
  if (!s || s.length < 2 || s.length > 140) return false;
  // Must be primarily Latin letters + Wylie punctuation (’, ., -, space, /)
  if (/[^\p{L}\s’.\-/,()]/u.test(s)) return false;
  // Disallow non-Wylie diacritics (IAST / French / German phonetic vowels like ö, ü, ä, é, ā, ś)
  if (/[äöüéèêàâîôûāīūṛṝḷṃḥśṣṇṭḍñṅ]/i.test(s)) return false;

  const lower = s.toLowerCase();
  // Strong Wylie morphological signatures:
  // 1. Tibetan prefix + root-letter capitalization (mKhan, dBang, rNying, bKa’, sDe, g.Ya’, bsTan, lHa, ’Jam)
  if (/(?:^|[\s-])(?:[bgdmrls]’?[A-Z]|g\.[Yy]|’[A-Z])/.test(s)) return true;
  // 2. Classic Tibetan Wylie consonant stacks / prefixes / suffixes
  const wylieMarkers = [
    /\b(?:bg|bd|bl|br|bs|bt|by|bz|dg|dm|dp|dr|dz|db|gd|gl|gn|gr|gs|gt|gz|g\.y|kh|mkh|mng|mtsh|mth|mdz|mch|ny|ng|ph|phy|rgy|rny|rje|rdo|rdz|rnam|rng|rts|sby|sde|sga|sgr|sgy|sku|sng|sny|spy|sri|st|th|tsh|zh|zl)/i,
    /’(?:gyur|dzin|byung|jigs|jam|phags|gro|khor|od|bras|bum|dug|chad|jug|tsho|khrul|dod)/i,
    /\b(?:bla\s+ma|gter\s+ma|dpe\s+cha|chos\s+rje|sprul\s+sku|mkhan\s+po|rgyud|mdo|rnam\s+thar|gsung\s+’bum|chos\s+’byung|grub\s+mtha’|tshig\s+don|snang|gtogs|zhes\s+pa)\b/i,
  ];
  let hits = 0;
  for (const re of wylieMarkers) {
    if (re.test(lower)) hits++;
  }
  if (hits >= 1 && /[’]|\b(?:ba|pa|po|mo|ma|bo|kyi|gyi|gi|la|na|du|tu|su|ru|las|nas|dang|zhes|ces|ste|te|de|ni|yang|kyang|’ang|gtogs|sel|chos|rgyal|snying|thig|mdzod|sde|mkhan|dbang|phyug|bsod|nams)\b/i.test(lower)) {
    return true;
  }
  return hits >= 2;
}

/**
 * Infer HMST category (proper_noun / title / term) from Wylie and phonetic pair.
 */
export function inferHmstCategory(
  wylie: string,
  phonetic: string,
  contextHint = '',
): PhoneticGlossaryCategory {
  const w = normalizeHmstWylieRaw(wylie);
  const p = phonetic.trim();

  // Explicit italic/title markers in original context (e.g., *Yasel* or 《...》)
  if (/\*[^*]+\*/.test(contextHint) && !/-/.test(w) && /[A-Z]/.test(w)) {
    return 'title';
  }

  // Classic Tibetan book title keywords
  if (
    /\b(?:bKa’\s+’gyur|bsTan\s+’gyur|chos\s+’byung|rnam\s+thar|mdzod|snying\s+thig|rgyud\s+’bum|g\.Ya’\s+sel|tshig\s+mdzod|gsung\s+’bum|lam\s+rim|sdom\s+gsum)\b/i.test(
      w,
    )
  ) {
    return 'title';
  }

  // Hyphenated Wylie with capitalized root letter → HMST proper noun (mKhan-po dBang-phyug-bsod-nams, rNying-ma, Sa-skya)
  if (/-/.test(w) && /[A-Z]/.test(w)) {
    return 'proper_noun';
  }

  // Personal titles / sects / monasteries in phonetic form
  if (
    /\b(?:Khenpo|Rinpoche|Tulku|Geshe|Sakya|Nyingma|Kagyu|Gelug|Jonang|Bön|Bon|Lhasa|Derge|Samye|Mindroling|Tsurphu|Sera|Drepung|Ganden|Tashilhunpo|Longchenpa|Tsongkhapa|Mipham|Rongzom|Atiśa|Atisha|Padmasambhava|Milarepa|Marpa|Gampopa|Sakya\s+Paṇḍita)\b/i.test(
      p,
    )
  ) {
    return 'proper_noun';
  }

  // Space-separated Wylie with capitalized first root letter (and not hyphenated) → book/text title
  if (/\s/.test(w) && !/-/.test(w) && /^[a-z’.]*[A-Z]/.test(w)) {
    return 'title';
  }

  // Single-word capitalized proper name in Wylie
  if (!/\s/.test(w) && /^[a-z’.]*[A-Z]/.test(w)) {
    return 'proper_noun';
  }

  return 'term';
}

const APPENDIX_HEADING_RE =
  /\b(?:appendix|appendices|glossary|tibetan\s+(?:names|terms|spellings|glossary|transliteration|index)|phonetic|wylie|index\s+of\s+tibetan|table\s+of\s+tibetan)\b|附錄|術語表|音寫|威利|藏文對照/i;

function isPlausiblePhonetic(text: string): boolean {
  const s = text.trim().replace(/^\*+|\*+$/g, '').trim();
  if (s.length < 2 || s.length > 80) return false;
  if (/^\d+[.)]?$/.test(s)) return false;
  if (/^(?:phonetic|wylie|tibetan|transcription|transliteration|english|term|name|page|no\.?|id)$/i.test(s)) {
    return false;
  }
  // Must contain at least two Latin letters
  if (!/[A-Za-zÀ-ÖØ-öø-ÿāīūṛṃḥśṣṇṭḍñṅ]{2,}/.test(s)) return false;
  // Should not look like a full prose sentence (> 7 words)
  if (s.split(/\s+/).length > 7) return false;
  return true;
}

/**
 * Zero-Token heuristic extractor that scans Appendix/Glossary/Table sections
 * (and inline `Phonetic (Wylie)` definitions) in a DocumentRecord.
 */
export function extractPhoneticGlossaryHeuristic(
  doc: DocumentRecord,
): PhoneticGlossaryEntry[] {
  const found = new Map<string, PhoneticGlossaryEntry>();

  const registerPair = (
    rawPhonetic: string,
    rawWylie: string,
    contextHint: string,
    sourcePage?: string,
    note?: string,
  ) => {
    const phonetic = rawPhonetic.trim().replace(/^\*+|\*+$/g, '').replace(/\s+/g, ' ').trim();
    const wylieClean = normalizeHmstWylieRaw(rawWylie);
    if (!isPlausiblePhonetic(phonetic)) return;
    if (!looksLikeTibetanWylie(wylieClean)) return;
    // Reject identical phonetic & wylie (no restoration value)
    if (phonetic.toLowerCase() === wylieClean.toLowerCase()) return;

    const key = phonetic.toLowerCase();
    const category = inferHmstCategory(wylieClean, phonetic, contextHint);
    const formatted = formatWylieHmst(wylieClean, category);
    const existing = found.get(key);
    if (!existing) {
      found.set(key, {
        id: randomUUID().slice(0, 10),
        phonetic,
        wylie: formatted.plain,
        category,
        note: note?.trim() || undefined,
        sourcePage,
      });
    } else if (!existing.note && note?.trim()) {
      existing.note = note.trim();
    }
  };

  // Identify appendix/glossary zones
  let inAppendixZone = false;
  const totalParas = doc.paragraphs.length;

  for (let idx = 0; idx < totalParas; idx++) {
    const para = doc.paragraphs[idx];
    const src = para.source || '';
    if (para.kind === 'heading' && APPENDIX_HEADING_RE.test(src)) {
      inAppendixZone = true;
      continue;
    }
    const isTailZone = idx >= Math.floor(totalParas * 0.72);
    const isTableOrList = inAppendixZone || isTailZone || /\|.+\|/.test(src);

    if (isTableOrList) {
      const lines = src.split(/\r?\n/);
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || /^\|?[\s:-]+\|[\s:|-]+$/.test(line)) continue;

        // Pattern A: Markdown table row `| Phonetic | Wylie | (Optional Note) |`
        if (line.includes('|')) {
          const cells = line
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim())
            .filter(Boolean);
          if (cells.length >= 2) {
            const [c0, c1, c2] = cells;
            if (looksLikeTibetanWylie(c1) && isPlausiblePhonetic(c0)) {
              registerPair(c0, c1, line, para.pageRange, c2);
              continue;
            }
            if (looksLikeTibetanWylie(c0) && isPlausiblePhonetic(c1)) {
              registerPair(c1, c0, line, para.pageRange, c2);
              continue;
            }
          }
        }

        // Pattern B: Delimited glossary line `Phonetic — Wylie` / `Phonetic : Wylie` / `Phonetic = Wylie` / `Phonetic\tWylie`
        const delimMatch = line.match(
          /^[-•*]?\s*([^*=—–:\t]{2,70}?)\s*(?:—|–|\s-\s|:\s+|\s=\s|\t+)\s*([^=—–\t]{2,110})$/,
        );
        if (delimMatch) {
          const left = delimMatch[1].trim();
          const right = delimMatch[2].trim();
          if (looksLikeTibetanWylie(right) && isPlausiblePhonetic(left)) {
            registerPair(left, right, line, para.pageRange);
            continue;
          }
          if (looksLikeTibetanWylie(left) && isPlausiblePhonetic(right)) {
            registerPair(right, left, line, para.pageRange);
            continue;
          }
        }
      }
    }

    // Pattern C (whole document): inline first-occurrence definition `Phonetic (Wylie)` or `*Phonetic* (*Wylie*)`
    // e.g., Khenpo Wangchuk Sönam (mKhan-po dBang-phyug-bsod-nams), Yasel (g.Ya’ sel), Nyingma (rNying-ma)
    const inlineRe =
      /(\*?[A-ZÄÖÜÉ][A-Za-zÀ-ÖØ-öø-ÿāīūṛṃḥśṣṇṭḍñṅ’'\-]+(?:\s+[A-ZÄÖÜÉa-zà-öø-ÿāīūṛṃḥśṣṇṭḍñṅ’'\-]+){0,4}\*?)\s*\(\s*(?:Tib\.?\s*|Wylie:?\s*)?(\*?[A-Za-z’'.\-\s]{3,80}\*?)\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = inlineRe.exec(src)) !== null) {
      const candidatePhonetic = m[1];
      const candidateWylie = m[2];
      if (looksLikeTibetanWylie(candidateWylie) && isPlausiblePhonetic(candidatePhonetic)) {
        registerPair(candidatePhonetic, candidateWylie, m[0], para.pageRange);
      }
    }
  }

  return Array.from(found.values()).toSorted((a, b) =>
    a.phonetic.localeCompare(b.phonetic, 'en', { sensitivity: 'base' }),
  );
}

/**
 * Optional AI-assisted Appendix / Glossary extraction for irregular layouts where
 * heuristic regex parsing might miss multi-line or prose-formatted tables.
 */
export async function extractPhoneticGlossaryWithAi(
  doc: DocumentRecord,
  model = 'gemini-4-hydrogen',
): Promise<PhoneticGlossaryEntry[]> {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('尚未設定 Gemini API Key，請先使用「0 Token 自動掃描附錄」或手動新增條目。');
  }

  // Prioritize appendix/glossary/tail paragraphs + any paragraphs with Wylie-like parens
  const total = doc.paragraphs.length;
  let appendixStart = -1;
  for (let i = 0; i < total; i++) {
    if (doc.paragraphs[i].kind === 'heading' && APPENDIX_HEADING_RE.test(doc.paragraphs[i].source || '')) {
      appendixStart = i;
      break;
    }
  }

  const candidateParas =
    appendixStart >= 0
      ? doc.paragraphs.slice(appendixStart)
      : doc.paragraphs.slice(Math.max(0, total - Math.min(total, 60)));

  const snippetParts: string[] = [];
  let charBudget = 0;
  for (const p of candidateParas) {
    const line = `[§${p.index + 1}${p.pageRange ? ` p.${p.pageRange}` : ''}] ${p.source}`;
    if (charBudget + line.length > 42_000) break;
    snippetParts.push(line);
    charBudget += line.length;
  }

  if (snippetParts.length === 0) {
    return extractPhoneticGlossaryHeuristic(doc);
  }

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `你是藏學語文學與《漢堡藏學體例手冊 (HMST)》專家。請從以下學術論文（特別是附錄、術語表、藏文音寫↔威利轉寫對照表或正文括號定義）中，萃取出所有「藏語音寫（Phonetic Transcription）↔ 標準 HMST 藏文威利轉寫（Wylie）」對照條目。

請嚴格遵守 HMST 正字法：
1. category = "proper_noun"：人名、頭銜、宗派、寺院、地名、教義學派 → 連字號連接音節、每詞首個基字 (ming gzhi) 大寫、絕不斜體，例如 mKhan-po dBang-phyug-bsod-nams、rNying-ma、Sa-skya、bKa’-brgyud、sDe-dge。
2. category = "title"：藏文書名、典籍題名 → 空格分隔不連字、首音節基字大寫，保留 g.y 句點與彎撇號 ’（U+2019），例如 g.Ya’ sel、bKa’ ’gyur、bsTan ’gyur。
3. category = "term"：藏文普通名詞、術語或引文片語 → 全小寫、空格分隔不連字，例如 bla ma、gter ma、snang sog gong gsum zhes pa ma gtogs。
4. 所有 ’a chung 一律使用彎撇號 ’（U+2019）。

請僅輸出合法 JSON 陣列（不要 Markdown 圍欄或額外說明）：
[{"phonetic": "Khenpo Wangchuk Sönam", "wylie": "mKhan-po dBang-phyug-bsod-nams", "category": "proper_noun", "note": "可選簡短中文釋義或空字串"}]

以下是論文內容：
${snippetParts.join('\n')}`;

  const interaction = await ai.interactions.create({
    model,
    input: prompt,
    generation_config: { thinking_level: 'low' },
  });

  recordUsage({
    feature: 'phonetic_glossary_extract',
    model,
    usage: interaction.usage,
    label: `附錄音寫↔Wylie 萃取 (${doc.title.slice(0, 24)})`,
  });

  const raw = (interaction.output_text || '').trim();
  const match = raw.match(/\[[\s\S]*\]/);
  if (!match) {
    return extractPhoneticGlossaryHeuristic(doc);
  }

  const parsed = JSON.parse(match[0]) as Array<{
    phonetic?: string;
    wylie?: string;
    category?: string;
    note?: string;
  }>;

  const dedup = new Map<string, PhoneticGlossaryEntry>();
  for (const item of parsed) {
    const phonetic = String(item.phonetic || '').trim();
    const wylieRaw = normalizeHmstWylieRaw(String(item.wylie || ''));
    if (!phonetic || !wylieRaw) continue;
    const category: PhoneticGlossaryCategory =
      item.category === 'proper_noun' || item.category === 'title' || item.category === 'term'
        ? item.category
        : inferHmstCategory(wylieRaw, phonetic);
    const formatted = formatWylieHmst(wylieRaw, category);
    dedup.set(phonetic.toLowerCase(), {
      id: randomUUID().slice(0, 10),
      phonetic,
      wylie: formatted.plain,
      category,
      note: item.note?.trim() || undefined,
    });
  }

  return Array.from(dedup.values()).toSorted((a, b) =>
    a.phonetic.localeCompare(b.phonetic, 'en', { sensitivity: 'base' }),
  );
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface MatchedGlossaryHit {
  entry: PhoneticGlossaryEntry;
  hmstMarkdown: string;
}

/**
 * Find all Phonetic Glossary terms occurring in a given source paragraph text.
 * Matches longest phonetic forms first to prevent partial prefix shadowing.
 */
export function findGlossaryMatchesInText(
  text: string,
  glossary: PhoneticGlossaryEntry[] | undefined,
): MatchedGlossaryHit[] {
  if (!text || !glossary || glossary.length === 0) return [];
  const sorted = [...glossary].toSorted((a, b) => b.phonetic.length - a.phonetic.length);
  const hits: MatchedGlossaryHit[] = [];
  const seenWylie = new Set<string>();

  for (const entry of sorted) {
    const p = entry.phonetic.trim();
    if (p.length < 2) continue;
    const re = new RegExp(`(?<![\\p{L}])${escapeRegExp(p)}(?![\\p{L}])`, 'iu');
    if (re.test(text)) {
      const wKey = normalizeHmstWylieRaw(entry.wylie).toLowerCase();
      if (!seenWylie.has(wKey)) {
        seenWylie.add(wKey);
        hits.push({
          entry,
          hmstMarkdown: formatWylieHmst(entry.wylie, entry.category).markdown,
        });
      }
    }
  }
  return hits;
}

/**
 * Build a concise prompt block injecting the document's Phonetic ↔ HMST Wylie glossary
 * into live Gemini translation calls so newly translated paragraphs automatically
 * restore original HMST Wylie in parentheses.
 */
export function buildPhoneticGlossaryPromptBlock(
  glossary: PhoneticGlossaryEntry[] | undefined,
  sourceText?: string,
  targetLang: AppLanguage = 'zh',
): string {
  if (!glossary || glossary.length === 0) return '';
  const relevant = sourceText
    ? findGlossaryMatchesInText(sourceText, glossary).map((h) => h.entry)
    : glossary.slice(0, 60);
  if (relevant.length === 0) return '';

  const lines = relevant.slice(0, 60).map((e) => {
    const hmst = formatWylieHmst(e.wylie, e.category).markdown;
    return `- ${e.phonetic} → ${hmst}${e.note ? ` (${e.note})` : ''}`;
  });

  if (targetLang === 'en') {
    return [
      '[Appendix Phonetic Transcription ↔ HMST Tibetan Wylie Glossary (Auto-annotate in translation)]',
      'Whenever the following Tibetan phonetic transcriptions appear in the source text, annotate their standard HMST Wylie transliteration in parentheses in the English translation (strictly preserving roman proper nouns and italic titles/terms):',
      ...lines,
    ].join('\n');
  }

  return [
    '【本文附錄音寫 ↔ HMST 藏文威利轉寫對照表（必須於譯文中自動還原標註）】',
    '當原文出現下列藏語音寫（Phonetic Transcription）時，請在繁體中文譯文中於該詞譯名後以括號直接補註其對應的 HMST 標準威利轉寫（嚴格遵守正體專名／斜體書名與術語）：',
    ...lines,
  ].join('\n');
}

function translationAlreadyContainsWylie(translation: string, wylie: string): boolean {
  const normTrans = normalizeHmstWylieRaw(translation).replace(/\*/g, '').toLowerCase();
  const normWylie = normalizeHmstWylieRaw(wylie).toLowerCase();
  return normTrans.includes(normWylie);
}

const RESTORATION_BLOCK_RE = /\n*\n?>\s*\*\*音寫還原（HMST）\*\*：[^\n]+$/u;

/**
 * Zero-Token retroactive pass: annotates existing translations in a DocumentRecord
 * with HMST Wylie behind phonetic terms (100% idempotent — never double-annotates).
 */
export function applyPhoneticGlossaryToDocument(doc: DocumentRecord): {
  annotatedParagraphs: number;
  annotatedMatches: number;
} {
  const glossary = doc.phoneticGlossary;
  if (!glossary || glossary.length === 0) {
    return { annotatedParagraphs: 0, annotatedMatches: 0 };
  }

  let annotatedParagraphs = 0;
  let annotatedMatches = 0;
  let inAppendixZone = false;

  for (const para of doc.paragraphs) {
    if (para.kind === 'heading' && APPENDIX_HEADING_RE.test(para.source || '')) {
      inAppendixZone = true;
      continue;
    }
    if (inAppendixZone) continue; // Do not alter the appendix table itself
    if (!para.translation || !para.translation.trim()) continue;
    if (para.kind === 'gloss') continue;

    const hits = findGlossaryMatchesInText(para.source || '', glossary);
    if (hits.length === 0) continue;

    // Strip any prior generated restoration footer so re-running stays 100% idempotent
    let nextTrans = para.translation.replace(RESTORATION_BLOCK_RE, '').trimEnd();
    const unanchoredHits: MatchedGlossaryHit[] = [];
    let paraChanged = false;

    for (const hit of hits) {
      if (translationAlreadyContainsWylie(nextTrans, hit.entry.wylie)) {
        continue;
      }
      // Case 1: The phonetic form literally appears in the translation → insert (HMST Wylie) right after first occurrence
      const litRe = new RegExp(
        `(?<![\\p{L}])(${escapeRegExp(hit.entry.phonetic)})(?![\\p{L}])(?!\\s*[（(])`,
        'iu',
      );
      if (litRe.test(nextTrans)) {
        nextTrans = nextTrans.replace(litRe, `$1（${hit.hmstMarkdown}）`);
        annotatedMatches++;
        paraChanged = true;
      } else {
        // Case 2: The translation rendered the phonetic name into Chinese (e.g., 堪布旺秋索南) → collect for clean inline HMST restoration note
        unanchoredHits.push(hit);
      }
    }

    if (unanchoredHits.length > 0) {
      const summary = unanchoredHits
        .map((h) => `${h.entry.phonetic} → ${h.hmstMarkdown}`)
        .join('；');
      nextTrans = `${nextTrans}\n\n> **音寫還原（HMST）**：${summary}`;
      annotatedMatches += unanchoredHits.length;
      paraChanged = true;
    }

    if (paraChanged && nextTrans !== para.translation) {
      para.translation = nextTrans;
      annotatedParagraphs++;
    }
  }

  return { annotatedParagraphs, annotatedMatches };
}
