import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  deleteCorpusEntryByKey,
  extractTrustedGlossHintsFromStore,
  extractVerifiedTermOverridesFromStore,
  getCorpusEntryByKey,
  getCorpusStorageStats,
  queryActiveReviewQueueFromStore,
  queryCorpusFromStore,
  queryMorphemeConcordanceFromStore,
  resolveCorpusStatusInternal,
  upsertCorpusEntries,
  type ActiveReviewQueueResult,
  type MorphemeConcordanceItem,
  type VerifiedTermOverride,
} from './corpusStore.js';
import { getDataDir } from './storage.js';

export type GrammarLanguage = 'tangut' | 'tibetan' | 'sanskrit';

export interface GrammarRuleEntry {
  id: string;
  language: GrammarLanguage;
  category:
    | 'directional_prefix'
    | 'verb_stem'
    | 'person_agreement'
    | 'case_marker'
    | 'converb'
    | 'negation_modality'
    | 'nominalization'
    | 'syntax'
    | 'lexicon';
  title: string;
  /** Comma-separated character/morpheme/Wylie/IAST patterns used for targeted low-token retrieval. */
  patterns?: string[];
  /** Always inject when glossing this language (keep concise!). */
  core?: boolean;
  /** Concise, authoritative grammatical rule or glossing convention. */
  rule: string;
  /** Canonical Leipzig abbreviation (e.g. PFV, ERG, CONV, NP, GEN). */
  glossTag?: string;
  /** Source textbook / reference (e.g. Keping, Gong Hwang-cherng, Jacques, Arakawa, Hahn). */
  source?: string;
}

export interface GrammarSourceMeta {
  id: string;
  language: GrammarLanguage;
  title: string;
  author?: string;
  importedAt: string;
  ruleCount: number;
}

export interface GrammarKbRecord {
  version: string;
  updatedAt: string;
  sources: GrammarSourceMeta[];
  rules: GrammarRuleEntry[];
}

export type CorpusVerificationStatus = 'verified' | 'imported' | 'draft';

export type InterpretationStance = 'consensus' | 'alternative' | 'critique' | 'personal';

export interface CorpusInterpretation {
  id: string;
  /** Scholar name (e.g. "Guillaume Jacques (向柏霖)", "Mathieu Beaudoin", "個人按語") */
  scholar: string;
  /** Bibliographic citation / folio / page / footnote (HMST-friendly) */
  citation?: string;
  /** Specific Tangut/Tibetan/Sanskrit word or morpheme under discussion */
  targetForm?: string;
  /** Proposed phonological reconstruction, gloss, or syntactic analysis */
  reading?: string;
  /** Epistemic stance in the Forschungsgeschichte */
  stance: InterpretationStance;
  /** Core argument, critique, or textual evidence */
  commentary: string;
  createdAt: string;
}

export type ParallelLang = 'tangut' | 'tibetan' | 'chinese' | 'sanskrit' | 'uyghur' | 'english' | 'other';

export interface ParallelWitness {
  lang: ParallelLang;
  label: string;
  text: string;
  glossMarkdown?: string;
  translation?: string;
}

export interface GlossCacheEntry {
  key: string;
  lang: string;
  sourceDoc?: string;
  /** Philological curation status:
   * - 'verified': human-verified gold gloss (highest priority for Prompt hints & model training)
   * - 'imported': imported from curated scholarly monographs/grammars/UD treebanks
   * - 'draft': unverified AI gloss (strictly quarantined from Prompt hints & model training)
   */
  status?: CorpusVerificationStatus;
  /** Model/engine provenance (e.g. 'local-tangut-glosser', 'gemini-4-neon', 'manual') */
  engine?: string;
  /** Timestamp when human reviewer marked this entry verified */
  verifiedAt?: string;
  /** Optional scholarly apparatus note / commentary */
  reviewerNote?: string;
  /** Structured multi-scholar philological apparatus / competing interpretations */
  interpretations?: CorpusInterpretation[];
  /** Parallel textual witnesses in other languages (e.g., Tangut ↔ Tibetan ↔ Chinese collation) */
  parallels?: ParallelWitness[];
  textSnippet: string;
  markdown: string;
  sentences: Array<{
    num?: string;
    ex: string;
    tokens: Array<{ gla: string; glb: string; glc: string }>;
    ft: string;
  }>;
  syntaxNote?: string;
  detectedScript: string;
  createdAt?: string;
  updatedAt: string;
}

const DEFAULT_GRAMMAR_RULES: GrammarRuleEntry[] = [
  // --- Tangut (西夏語) Core Baseline ---
  {
    id: 'tgt-core-order',
    language: 'tangut',
    category: 'syntax',
    title: '西夏語基本語序與中心語後置',
    core: true,
    rule: 'SOV 語序；屬格/修飾語前置，形容詞常後置；格助詞與後置詞附於名詞組末；動詞帶趨向前綴與人稱一致後綴。',
    source: 'Built-in Tangut Baseline',
  },
  {
    id: 'tgt-dir-pfx',
    language: 'tangut',
    category: 'directional_prefix',
    title: '趨向前綴（I 類完成體 PFV / II 類未然祈願 OPT）',
    patterns: ['𗈪', '𗭊', '𗱢', '𘀆', '𘙌', '𘊐', '𗋚', '𗘯', '𗞞', '𘗐', '𗌽', '𘙇', '𗏺'],
    rule: '動詞趨向前綴分 I 類（已然/完成 PFV）與 II 類（未然/祈願 OPT）七組：向上 𗈪(ˑa-)/𗭊(ˑjij-)、向下 𗱢(nja-)/𘀆(njij-)、向內/靠近 𘙌(kjɨ-)/𘊐(kjij-)、向外 𗋚(wjɨ-)/𗘯(wjij-)、朝向 𗞞(rjɨr-)/𘗐(rjij-)、離去 𗌽(djɨ-)/𘗐(rjij-)、指示 𘙇(vjɨ-)/𗏺(vjij-)。',
    glossTag: 'PFV/OPT',
    source: 'Built-in Tangut Baseline',
  },
  {
    id: 'tgt-case',
    language: 'tangut',
    category: 'case_marker',
    title: '核心格助詞與話題標記（TOP / AntiERG / ERG / INS / LOC）',
    patterns: ['𗫂', '𗗙', '𘝦𘃡', '𗳒', '𘕿', '𘋩', '𘂤', '𗀔', '𗅁', '𘇂', '𗑠', '𗸒'],
    rule: '𗫂(tja¹) 話題標記 TOP（= 藏 ནི，非屬格）；𗗙(ˑjij¹) 反作格 AntiERG（依句法槽位兼標屬格 GEN、為格 DAT、受格/賓格 ACC）；𘝦𘃡(dźjɨ-wji¹) 作格 ERG；𗳒(ŋwu²) 具格 INS；𘕿(ɣa²) 處格/從格 LOC/ABL；𘋩(do²) 向格 ALL；𗑠(rjir²) 協同格 COM；𗸒(su¹) 比格 COMP。',
    glossTag: 'TOP/AntiERG/ERG/INS',
    source: 'Built-in Tangut Baseline',
  },
  {
    id: 'tgt-agr',
    language: 'tangut',
    category: 'person_agreement',
    title: '動詞人稱一致後綴與多功能語素 𘂆（FOC / -2DU / -CONC）',
    patterns: ['𗧓', '𘉞', '𗐱', '𘂆'],
    rule: '𗧓(ŋa²) 1SG、𘉞(nja²) 2SG、𗐱(nji²) 1PL/2PL 置於動詞詞幹後表主語或賓語人稱一致（常伴隨動詞 B 詞幹交替）；𘂆(tsjɨ¹) 兼具焦點/「也」副詞 FOC、第二人稱雙數一致後綴 -2DU 與讓步從句標記 -CONC（= 藏 -འང）三重功能。',
    glossTag: '1SG/2SG/PL/FOC/-2DU/-CONC',
    source: 'Built-in Tangut Baseline',
  },
  {
    id: 'tgt-neg',
    language: 'tangut',
    category: 'negation_modality',
    title: '四大否定助詞與禁止式（𗅋 / 𗷝 / 𘖑 / 𘅇）',
    patterns: ['𗅋', '𗷝', '𘖑', '𘅇'],
    rule: '𗅋(mji¹) 一般/基本否定 NEG；𗷝(mjij¹) 過去/完成否定 NEG.PST；𘖑(mjɨ¹) 情態否定 NEG.MOD；𘅇(tji¹) 禁止祈使 PROH。動詞趨向前綴恆置於否定詞之前（前綴 + 否定詞 + 動詞）。',
    glossTag: 'NEG/NEG.PST/NEG.MOD/PROH',
    source: 'Built-in Tangut Baseline',
  },
  // --- Classical Tibetan (古典藏語) Core Baseline ---
  {
    id: 'tib-core-case',
    language: 'tibetan',
    category: 'case_marker',
    title: '藏語格助詞與名物化',
    core: true,
    rule: 'ཀྱི/གྱི/གི/འི/ཡི=-GEN；ཀྱིས/གྱིས/གིས/ས/ཡིས=-ERG/INS；ལ=-DAT/LOC；ན=-LOC；སུ/རུ/ཏུ/དུ/ར=-ALL/TERM；ནས/ལས=-ABL；ནི=-TOP；པ/བ=-NP。',
    source: 'Built-in Tibetan Baseline',
  },
  {
    id: 'tib-core-conv',
    language: 'tibetan',
    category: 'converb',
    title: '連動詞與句末助詞',
    patterns: ['ནས', 'སྟེ', 'ཏེ', 'དེ', 'ཅིང', 'ཞིང', 'ཤིང', 'པས', 'བས', 'དོ', 'ཏོ', 'ནོ', 'སོ'],
    rule: 'ནས=-CONV(之後)；སྟེ/ཏེ/དེ=-CONV；ཅིང/ཞིང/ཤིང=-COORD；པས/བས=-CONV(因為/之後)；དོ/ཏོ/ནོ/སོ=-SFP。',
    source: 'Built-in Tibetan Baseline',
  },
  // --- Sanskrit (梵語) Core Baseline ---
  {
    id: 'skt-core',
    language: 'sanskrit',
    category: 'syntax',
    title: '梵語連聲切分與形態標註',
    core: true,
    rule: '按詞幹切分連聲（sandhi），標明格.數.性（NOM/ACC/INS/DAT/ABL/GEN/LOC + SG/DU/PL + M/F/N）與動詞時態語態（PRS/AOR/PFV/OPT/IMP/PTCP/GER/INF），複合詞依 bahuvrīhi / tatpuruṣa 等保留 - 連字號。',
    source: 'Built-in Sanskrit Baseline',
  },
];

function getGrammarKbPath(): string {
  return path.join(getDataDir(), 'grammar_kb.json');
}

function getGlossCorpusPath(): string {
  return path.join(getDataDir(), 'gloss_cache.json');
}

function getRuntimeGlossCachePath(): string {
  return path.join(getDataDir(), 'gloss_runtime_cache.json');
}

let cachedGrammarKb: {
  filePath: string;
  mtimeMs: number;
  size: number;
  record: GrammarKbRecord;
} | null = null;

export function getGrammarKb(): GrammarKbRecord {
  const filePath = getGrammarKbPath();
  if (fs.existsSync(filePath)) {
    try {
      const st = fs.statSync(filePath);
      const mtimeMs = Math.floor(st.mtimeMs);
      if (
        cachedGrammarKb &&
        cachedGrammarKb.filePath === filePath &&
        cachedGrammarKb.mtimeMs === mtimeMs &&
        cachedGrammarKb.size === st.size
      ) {
        return cachedGrammarKb.record;
      }
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<GrammarKbRecord>;
      if (Array.isArray(parsed.rules)) {
        const record: GrammarKbRecord = {
          version: parsed.version || '1.0',
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          sources: Array.isArray(parsed.sources) ? parsed.sources : [],
          rules: parsed.rules,
        };
        cachedGrammarKb = { filePath, mtimeMs, size: st.size, record };
        return record;
      }
    } catch {
      // fall through to default
    }
  }
  const initial: GrammarKbRecord = {
    version: '1.0',
    updatedAt: new Date().toISOString(),
    sources: [],
    rules: DEFAULT_GRAMMAR_RULES,
  };
  return initial;
}

export function getTangutGrammarRuleCount(): number {
  const kb = getGrammarKb();
  let count = 0;
  for (const r of kb.rules) {
    if (r.language === 'tangut') count++;
  }
  return count;
}

export function saveGrammarKb(kb: GrammarKbRecord): GrammarKbRecord {
  const filePath = getGrammarKbPath();
  const next: GrammarKbRecord = {
    ...kb,
    updatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
  cachedGrammarKb = null;
  return next;
}

const USER_VERIFIED_TERM_SOURCE_PREFIX = 'user-verified-terminology';
const USER_VERIFIED_TERM_SOURCE_TITLE = '個人審定詞彙與術語規則（人工校定自動同步）';
const USER_TERM_RULE_ID_PREFIX = 'user-term-';

function cleanGlossFormForRule(raw: string): string {
  return String(raw || '')
    .replace(/^[「『《〈"“‘(\[\s]+/, '')
    .replace(/[」』》〉"”’)\],.;:，。；：、།༎।॥\s]+$/, '')
    .trim();
}

function isMeaningfulTermForm(form: string, lang: GrammarLanguage): boolean {
  if (!form) return false;
  if (/^[\[\]?？\-—_.\d\s]+$/.test(form)) return false;
  if (lang === 'tangut') {
    return /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(form);
  }
  if (lang === 'tibetan') {
    return /[\u0F00-\u0FFF]/.test(form) || form.length >= 2;
  }
  return form.length >= 2;
}

function isMeaningfulGlossValue(glc: string): boolean {
  const v = String(glc || '').trim();
  if (!v) return false;
  if (/^[-—?？\[\]…\s]+$/.test(v)) return false;
  return true;
}

function makeUserTermRuleId(lang: GrammarLanguage, form: string): string {
  const hash = createHash('md5').update(`${lang}:${form}`).digest('hex').slice(0, 10);
  return `${USER_TERM_RULE_ID_PREFIX}${lang}-${hash}`;
}

/**
 * Automatically syncs user-corrected or verified lexical/terminology glosses into
 * `grammar_kb.json` under a dedicated source (`user-verified-terminology-<lang>`),
 * using deterministic IDs so re-edits update existing term rules in place with zero duplicates.
 */
export function syncVerifiedTermsToGrammarKb(params: {
  oldSentences?: Array<{ ex?: string; tokens?: Array<{ gla: string; glb: string; glc: string }> }>;
  newSentences: Array<{ ex?: string; tokens?: Array<{ gla: string; glb: string; glc: string }> }>;
  sourceDoc?: string;
  langOverride?: GrammarLanguage;
  includeUnchangedCompounds?: boolean;
}): { syncedTermsCount: number; syncedTerms: string[] } {
  const sourceDoc = (params.sourceDoc || '個人閱讀器校定').trim();
  const oldSentences = Array.isArray(params.oldSentences) ? params.oldSentences : [];
  const hasBaseline = oldSentences.some((s) => Array.isArray(s.tokens) && s.tokens.length > 0);

  // Build old token lookup to isolate explicitly corrected / newly grouped terms
  const oldByForm = new Map<string, Set<string>>();
  for (const s of oldSentences) {
    for (const tok of s.tokens || []) {
      const f = cleanGlossFormForRule(tok.gla);
      const g = String(tok.glc || '').trim();
      if (!f || !g) continue;
      const set = oldByForm.get(f) || new Set<string>();
      set.add(g);
      oldByForm.set(f, set);
    }
  }

  const candidates = new Map<
    string,
    { lang: GrammarLanguage; form: string; glb: string; glc: string; ex: string }
  >();

  for (const s of params.newSentences || []) {
    const ex = String(s.ex || '').trim();
    const tokens = Array.isArray(s.tokens) ? s.tokens : [];
    const blockLang =
      params.langOverride ||
      detectGlossBlockLang(ex + tokens.map((t) => t.gla).join(''));

    for (const tok of tokens) {
      const form = cleanGlossFormForRule(tok.gla);
      const glc = String(tok.glc || '').trim();
      const glb = String(tok.glb || '').trim();
      if (!isMeaningfulTermForm(form, blockLang) || !isMeaningfulGlossValue(glc)) continue;

      const oldGlcs = oldByForm.get(form);
      const isEditedOrRegrouped = hasBaseline && (!oldGlcs || !oldGlcs.has(glc));
      const charCount = Array.from(form).length;
      const hasRichNote = /[（(]|[\u0F00-\u0FFF]|對應|藏語|梵語/.test(glc);
      const isNotableCompound =
        (blockLang === 'tangut' && charCount >= 2) ||
        (blockLang !== 'tangut' && form.length >= 3) ||
        hasRichNote;

      if (
        isEditedOrRegrouped ||
        (!hasBaseline && isNotableCompound) ||
        (params.includeUnchangedCompounds && isNotableCompound)
      ) {
        candidates.set(`${blockLang}::${form}`, {
          lang: blockLang,
          form,
          glb,
          glc,
          ex,
        });
      }
    }
  }

  if (candidates.size === 0) {
    return { syncedTermsCount: 0, syncedTerms: [] };
  }

  const kb = getGrammarKb();
  const byId = new Map<string, GrammarRuleEntry>(kb.rules.map((r) => [r.id, r]));
  const touchedLangs = new Set<GrammarLanguage>();
  const syncedTerms: string[] = [];

  for (const item of candidates.values()) {
    const id = makeUserTermRuleId(item.lang, item.form);
    const glbNote = item.glb ? `（擬音／轉寫：${item.glb}）` : '';
    const exNote = item.ex ? `；例句：${item.ex.slice(0, 48)}` : '';
    const entry: GrammarRuleEntry = {
      id,
      language: item.lang,
      category: 'lexicon',
      title: `審定詞彙：${item.form}${item.glb ? ` (${item.glb})` : ''}`,
      patterns: [item.form],
      core: false,
      rule: `人工審定固定標註：遇到「${item.form}」${glbNote}時，優先標註為「${item.glc}」。（來源：${sourceDoc}${exNote}）`,
      glossTag: item.glc,
      source: USER_VERIFIED_TERM_SOURCE_TITLE,
    };
    byId.set(id, entry);
    touchedLangs.add(item.lang);
    syncedTerms.push(item.form);
  }

  const nextRules = Array.from(byId.values());
  const now = new Date().toISOString();
  const nextSources = [...kb.sources];

  for (const lang of touchedLangs) {
    const sourceId = `${USER_VERIFIED_TERM_SOURCE_PREFIX}-${lang}`;
    const langRuleCount = nextRules.filter(
      (r) => r.language === lang && r.id.startsWith(USER_TERM_RULE_ID_PREFIX),
    ).length;
    const existingIdx = nextSources.findIndex(
      (s) => s.id === sourceId || (s.language === lang && s.title === USER_VERIFIED_TERM_SOURCE_TITLE),
    );
    const meta: GrammarSourceMeta = {
      id: sourceId,
      language: lang,
      title: USER_VERIFIED_TERM_SOURCE_TITLE,
      author: 'User Verified (Vyutpatti)',
      importedAt: now,
      ruleCount: langRuleCount,
    };
    if (existingIdx >= 0) {
      nextSources[existingIdx] = meta;
    } else {
      nextSources.unshift(meta);
    }
  }

  saveGrammarKb({
    version: kb.version,
    updatedAt: now,
    sources: nextSources,
    rules: nextRules,
  });

  return { syncedTermsCount: syncedTerms.length, syncedTerms };
}

/**
 * Returns user-verified term overrides matching `text`, combining:
 * 1. `grammar_kb.json` user-verified terminology rules (`user-term-*`, highest priority)
 * 2. `gloss_cache.json` / SQLite `corpus_tokens` with `status === 'verified'` ONLY
 * Ordered longest-form first so multi-character compounds take precedence over single chars.
 */
export function getVerifiedTermOverridesForText(
  lang: GrammarLanguage,
  text: string,
  maxItems = 24,
): VerifiedTermOverride[] {
  const byForm = new Map<string, VerifiedTermOverride>();

  // 1. User-verified terminology rules in grammar_kb.json (highest priority)
  const kb = getGrammarKb();
  for (const r of kb.rules) {
    if (r.language !== lang || !r.id.startsWith(USER_TERM_RULE_ID_PREFIX)) continue;
    const glc = String(r.glossTag || '').trim();
    if (!glc) continue;
    const glbMatch = r.title.match(/\(([^)]+)\)\s*$/);
    const glb = glbMatch?.[1]?.trim() || undefined;
    for (const pat of r.patterns || []) {
      const form = String(pat || '').trim();
      if (form && text.includes(form) && !byForm.has(form)) {
        byForm.set(form, { form, glb, glc, source: 'kb' });
      }
    }
  }

  // 2. Verified corpus tokens (status === 'verified' ONLY)
  const corpusOverrides = extractVerifiedTermOverridesFromStore(
    getGlossCorpusPath(),
    lang,
    text,
    maxItems,
  );
  for (const item of corpusOverrides) {
    if (!byForm.has(item.form)) {
      byForm.set(item.form, item);
    }
  }

  return Array.from(byForm.values())
    .sort((a, b) => Array.from(b.form).length - Array.from(a.form).length)
    .slice(0, maxItems);
}

export function mergeGrammarRules(params: {
  language: GrammarLanguage;
  sourceTitle: string;
  author?: string;
  rules: Array<Omit<GrammarRuleEntry, 'id' | 'language'> & { id?: string }>;
}): GrammarKbRecord {
  const kb = getGrammarKb();
  const sourceId = `gsrc-${randomUUID().slice(0, 8)}`;
  const existingByKey = new Map(
    kb.rules.map((r) => [`${r.language}::${r.title.trim().toLowerCase()}`, r]),
  );

  let addedOrUpdated = 0;
  for (const r of params.rules) {
    if (!r.title?.trim() || !r.rule?.trim()) continue;
    const key = `${params.language}::${r.title.trim().toLowerCase()}`;
    const entry: GrammarRuleEntry = {
      id: r.id?.trim() || existingByKey.get(key)?.id || `gr-${randomUUID().slice(0, 8)}`,
      language: params.language,
      category: r.category || 'syntax',
      title: r.title.trim(),
      patterns: Array.isArray(r.patterns) ? r.patterns.filter(Boolean) : undefined,
      core: Boolean(r.core),
      rule: r.rule.trim(),
      glossTag: r.glossTag?.trim() || undefined,
      source: r.source?.trim() || params.sourceTitle,
    };
    existingByKey.set(key, entry);
    addedOrUpdated += 1;
  }

  const nextSources = kb.sources.filter(
    (s) => !(s.language === params.language && s.title === params.sourceTitle),
  );
  nextSources.unshift({
    id: sourceId,
    language: params.language,
    title: params.sourceTitle,
    author: params.author?.trim() || undefined,
    importedAt: new Date().toISOString(),
    ruleCount: addedOrUpdated,
  });

  return saveGrammarKb({
    version: kb.version,
    updatedAt: new Date().toISOString(),
    sources: nextSources,
    rules: Array.from(existingByKey.values()),
  });
}

/**
 * Token-frugal targeted grammar retrieval:
 * Injects ONLY core rules + rules whose morpheme patterns actually occur in `text`.
 * Keeps grammar injection compact (~100–250 tokens) instead of dumping whole textbooks!
 */
export function getRelevantGrammarPromptBlock(
  scriptOrLang: string,
  text: string,
  maxRules = 14,
): string {
  const lower = scriptOrLang.toLowerCase();
  let lang: GrammarLanguage | null = null;
  if (lower.includes('tangut')) lang = 'tangut';
  else if (lower.includes('tibetan')) lang = 'tibetan';
  else if (lower.includes('sanskrit')) lang = 'sanskrit';
  if (!lang) return '';

  const kb = getGrammarKb();
  const candidates = kb.rules.filter((r) => r.language === lang);
  if (candidates.length === 0) return '';

  const selected: GrammarRuleEntry[] = [];
  const seen = new Set<string>();

  // 0. User-verified terminology rules matching this exact passage ALWAYS go first
  for (const r of candidates) {
    if (selected.length >= maxRules) break;
    if (
      r.id.startsWith(USER_TERM_RULE_ID_PREFIX) &&
      r.patterns &&
      r.patterns.some((p) => p && text.includes(p))
    ) {
      selected.push(r);
      seen.add(r.id);
    }
  }

  // 1. Pattern-matched rules next (highest relevance to this exact passage)
  for (const r of candidates) {
    if (selected.length >= maxRules) break;
    if (!seen.has(r.id) && r.patterns && r.patterns.some((p) => p && text.includes(p))) {
      selected.push(r);
      seen.add(r.id);
    }
  }

  // 2. Always include core baseline rules for this language
  for (const r of candidates) {
    if (selected.length >= maxRules) break;
    if (r.core && !seen.has(r.id)) {
      selected.push(r);
      seen.add(r.id);
    }
  }

  if (selected.length === 0) return '';

  const lines = selected.map((r) => {
    const tag = r.glossTag ? ` [${r.glossTag}]` : '';
    return `- ${r.title}${tag}: ${r.rule}`;
  });
  return `【內建${lang === 'tangut' ? '西夏語' : lang === 'tibetan' ? '古典藏語' : '梵語'}語法規則（按需精準檢索）】\n${lines.join('\n')}`;
}

// --- Permanent Curated Gloss Corpus (SQLite + FTS5 + Atomic JSON Sync) vs. Ephemeral Runtime AI Cache ---

const RUNTIME_CACHE_MAX_ENTRIES = 2000;

export function resolveCorpusStatus(entry: Partial<GlossCacheEntry>): CorpusVerificationStatus {
  return resolveCorpusStatusInternal(entry);
}

export function getCorpusEngineInfo(): {
  engine: 'sqlite-fts5' | 'memory-index';
  dbPath: string | null;
  totalEntries: number;
} {
  return getCorpusStorageStats(getGlossCorpusPath());
}

function loadJsonEntryMap(filePath: string): Record<string, GlossCacheEntry> {
  if (!fs.existsSync(filePath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Record<string, GlossCacheEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadRuntimeGlossCacheMap(): Record<string, GlossCacheEntry> {
  return loadJsonEntryMap(getRuntimeGlossCachePath());
}

/**
 * Ephemeral AI response cache saver — physically isolated from the permanent corpus
 * and safely bounded to RUNTIME_CACHE_MAX_ENTRIES (LRU by updatedAt).
 */
function saveRuntimeGlossCacheMap(map: Record<string, GlossCacheEntry>): void {
  const filePath = getRuntimeGlossCachePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const entries = Object.values(map);
  const target =
    entries.length > RUNTIME_CACHE_MAX_ENTRIES
      ? Object.fromEntries(
          entries
            .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
            .slice(0, RUNTIME_CACHE_MAX_ENTRIES)
            .map((e) => [e.key, e]),
        )
      : map;
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(target, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

export function buildGlossCacheKey(params: {
  text: string;
  lang: string;
  includeSyntaxNote?: boolean;
}): string {
  const norm = params.text.replace(/\s+/g, ' ').trim();
  const raw = `${params.lang}::${params.includeSyntaxNote ? 'note' : 'plain'}::${norm}`;
  return createHash('sha256').update(raw, 'utf-8').digest('hex').slice(0, 24);
}

/**
 * Looks up an exact-text gloss hit: checks permanent corpus (SQLite primary key) FIRST,
 * then falls back to ephemeral runtime cache (gloss_runtime_cache.json).
 */
export function lookupGlossCache(key: string): GlossCacheEntry | null {
  const corpusHit = getCorpusEntryByKey(getGlossCorpusPath(), key);
  if (corpusHit) return corpusHit;
  const runtime = loadRuntimeGlossCacheMap();
  if (runtime[key]) {
    return { ...runtime[key], status: 'draft' };
  }
  return null;
}

/**
 * Stores an unverified AI runtime response into the isolated ephemeral cache ONLY
 * (gloss_runtime_cache.json) — NEVER writes unreviewed AI output into the permanent corpus!
 */
export function storeGlossCache(entry: GlossCacheEntry): void {
  const runtime = loadRuntimeGlossCacheMap();
  runtime[entry.key] = {
    ...entry,
    status: 'draft',
  };
  saveRuntimeGlossCacheMap(runtime);
}

export function clearRuntimeGlossCache(): { ok: boolean; clearedCount: number } {
  const runtime = loadRuntimeGlossCacheMap();
  const clearedCount = Object.keys(runtime).length;
  const filePath = getRuntimeGlossCachePath();
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  return { ok: true, clearedCount };
}

/**
 * Extracts up to `maxItems` matching form->glc pairs strictly from TRUSTED permanent corpus entries
 * (`verified` first, then `imported`) via indexed SQLite token table.
 */
export function extractPersonalGlossHints(text: string, maxItems = 12): string {
  return extractTrustedGlossHintsFromStore(getGlossCorpusPath(), text, maxItems);
}

export function listGlossCorpus(params?: {
  lang?: string;
  query?: string;
  source?: string;
  status?: 'all' | CorpusVerificationStatus;
  hasApparatus?: boolean;
  hasParallels?: boolean;
  limit?: number;
  offset?: number;
}): {
  totalEntries: number;
  totalSentences: number;
  filteredEntries: number;
  apparatusCount: number;
  parallelCount: number;
  statusCounts: { all: number; verified: number; imported: number; draft: number };
  sources: Array<{
    name: string;
    count: number;
    verifiedCount?: number;
    importedCount?: number;
    draftCount?: number;
  }>;
  entries: GlossCacheEntry[];
  storageEngine: 'sqlite-fts5' | 'memory-index';
} {
  return queryCorpusFromStore(getGlossCorpusPath(), params);
}

export function listMorphemeConcordance(params?: {
  lang?: string;
  query?: string;
  minCount?: number;
  divergentOnly?: boolean;
  limit?: number;
  offset?: number;
}): {
  totalHeadwords: number;
  filteredHeadwords: number;
  totalTokensIndexed: number;
  items: MorphemeConcordanceItem[];
  storageEngine: 'sqlite-fts5' | 'memory-index';
} {
  return queryMorphemeConcordanceFromStore(getGlossCorpusPath(), params);
}

export function listActiveReviewQueue(params?: {
  scope?: 'imported' | 'draft' | 'all';
  focus?: 'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain';
  source?: string;
  limit?: number;
}): ActiveReviewQueueResult {
  return queryActiveReviewQueueFromStore(getGlossCorpusPath(), params);
}

export function addCorpusInterpretation(
  key: string,
  payload: {
    scholar: string;
    citation?: string;
    targetForm?: string;
    reading?: string;
    stance?: InterpretationStance;
    commentary: string;
  },
): GlossCacheEntry {
  const corpusPath = getGlossCorpusPath();
  const existing = getCorpusEntryByKey(corpusPath, key);
  if (!existing) {
    throw new Error('找不到指定的語料條目。');
  }
  const scholar = String(payload.scholar || '').trim();
  const commentary = String(payload.commentary || '').trim();
  if (!scholar) throw new Error('請填寫學者姓名或「個人按語」。');
  if (!commentary) throw new Error('請填寫考釋觀點、異說或按語內容。');

  const stance: InterpretationStance =
    payload.stance === 'consensus' ||
    payload.stance === 'alternative' ||
    payload.stance === 'critique' ||
    payload.stance === 'personal'
      ? payload.stance
      : 'alternative';

  const now = new Date().toISOString();
  const item: CorpusInterpretation = {
    id: `interp-${randomUUID().slice(0, 12)}`,
    scholar,
    citation: payload.citation?.trim() || undefined,
    targetForm: payload.targetForm?.trim() || undefined,
    reading: payload.reading?.trim() || undefined,
    stance,
    commentary,
    createdAt: now,
  };

  const next: GlossCacheEntry = {
    ...existing,
    status: resolveCorpusStatus(existing),
    interpretations: [...(existing.interpretations || []), item],
    updatedAt: now,
  };
  upsertCorpusEntries(corpusPath, [next]);
  return next;
}

export function deleteCorpusInterpretation(key: string, interpId: string): GlossCacheEntry {
  const corpusPath = getGlossCorpusPath();
  const existing = getCorpusEntryByKey(corpusPath, key);
  if (!existing) {
    throw new Error('找不到指定的語料條目。');
  }
  const list = existing.interpretations || [];
  const filtered = list.filter((i) => i.id !== interpId);
  if (filtered.length === list.length) {
    throw new Error('找不到指定的考異條目。');
  }
  const next: GlossCacheEntry = {
    ...existing,
    status: resolveCorpusStatus(existing),
    interpretations: filtered.length > 0 ? filtered : undefined,
    updatedAt: new Date().toISOString(),
  };
  upsertCorpusEntries(corpusPath, [next]);
  return next;
}

function parseGlcTokensSimple(raw: string): string[] {
  const cleaned = raw.replace(/\u00a0/g, ' ').trim();
  if (!cleaned) return [];
  const items: string[] = [];
  let i = 0;
  const n = cleaned.length;
  while (i < n) {
    while (i < n && /\s/.test(cleaned[i])) i++;
    if (i >= n) break;
    if (cleaned[i] === '[') {
      let depth = 1;
      const start = i + 1;
      i++;
      while (i < n && depth > 0) {
        if (cleaned[i] === '[') depth++;
        else if (cleaned[i] === ']') depth--;
        i++;
      }
      const inside = depth === 0 ? cleaned.slice(start, i - 1).trim() : cleaned.slice(start).trim();
      if (inside) items.push(inside);
    } else {
      const start = i;
      while (i < n && !/\s/.test(cleaned[i])) i++;
      const tok = cleaned.slice(start, i).trim();
      if (tok) items.push(tok);
    }
  }
  return items;
}

interface ParsedGlossBlockSentence {
  num: string;
  ex: string;
  tokens: Array<{ gla: string; glb: string; glc: string }>;
  ft: string;
  rawBlock: string;
}

function parseGlossBlocksFromMarkdown(md: string): ParsedGlossBlockSentence[] {
  const blockRe = /```gloss\s*\n([\s\S]*?)```/g;
  const blocks: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(md)) !== null) {
    if (m[1].trim()) blocks.push(m[1].trim());
  }
  if (blocks.length === 0 && /\\gla\s+/.test(md)) {
    blocks.push(md.trim());
  }

  const parsed: ParsedGlossBlockSentence[] = [];
  for (const blk of blocks) {
    const lines = blk.split(/\r?\n/);
    let num = '';
    let ex = '';
    let gla = '';
    let glb = '';
    let glc = '';
    let ft = '';
    for (const line of lines) {
      const t = line.trim();
      if (t.startsWith('\\num ')) num = t.slice(5).trim();
      else if (t.startsWith('\\ex ')) ex = t.slice(4).trim();
      else if (t.startsWith('\\gla ')) gla = t.slice(5).trim();
      else if (t.startsWith('\\glb ')) glb = t.slice(5).trim();
      else if (t.startsWith('\\glc ')) glc = t.slice(5).trim();
      else if (t.startsWith('\\ft ')) ft = t.slice(4).trim();
    }
    if (!gla || !glb || !glc) continue;
    const ta = gla.split(/\s+/);
    const tb = glb.split(/\s+/);
    const tc = parseGlcTokensSimple(glc);
    const maxLen = Math.max(ta.length, tb.length, tc.length);
    if (maxLen === 0) continue;

    const tokens = Array.from({ length: maxLen }, (_, i) => ({
      gla: ta[i] || '—',
      glb: tb[i] || '—',
      glc: tc[i] || '—',
    }));
    parsed.push({
      num,
      ex: ex || gla,
      tokens,
      ft,
      rawBlock: blk,
    });
  }
  return parsed;
}

export function saveGlossBlocksToCorpus(payload: {
  markdown: string;
  sourceDoc?: string;
  lang?: GrammarLanguage;
  status?: CorpusVerificationStatus;
  engine?: string;
  reviewerNote?: string;
}): { ok: boolean; savedCount: number; totalEntries: number; status: CorpusVerificationStatus } {
  const md = String(payload.markdown || '').trim();
  if (!md) {
    throw new Error('沒有可寫入的萊比錫標註內容。');
  }

  const corpusPath = getGlossCorpusPath();
  const parsedBlocks = parseGlossBlocksFromMarkdown(md);
  if (parsedBlocks.length === 0) {
    throw new Error('找不到有效的 \\gla / \\glb / \\glc 萊比錫標註結構。');
  }

  const now = new Date().toISOString();
  const sourceDoc = (payload.sourceDoc || '個人閱讀器標註語料').trim();
  const requestedStatus: CorpusVerificationStatus =
    payload.status === 'verified' || payload.status === 'imported' || payload.status === 'draft'
      ? payload.status
      : 'draft';
  const toUpsert: GlossCacheEntry[] = [];

  for (const blk of parsedBlocks) {
    const detectedLang: GrammarLanguage =
      payload.lang ||
      (/[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(blk.ex + blk.tokens.map((t) => t.gla).join(''))
        ? 'tangut'
        : /[\u0F00-\u0FFF]/.test(blk.ex)
          ? 'tibetan'
          : 'sanskrit');

    const key = createHash('md5')
      .update(`${detectedLang}:${blk.ex}`)
      .digest('hex')
      .slice(0, 24);
    const existing = getCorpusEntryByKey(corpusPath, key);
    // Protect human-verified gold entries from accidental downgrade back to draft
    const finalStatus: CorpusVerificationStatus =
      existing && resolveCorpusStatus(existing) === 'verified' && requestedStatus === 'draft'
        ? 'verified'
        : requestedStatus;

    toUpsert.push({
      key,
      lang: detectedLang,
      sourceDoc,
      status: finalStatus,
      engine: payload.engine || existing?.engine,
      verifiedAt: finalStatus === 'verified' ? existing?.verifiedAt || now : existing?.verifiedAt,
      reviewerNote: payload.reviewerNote !== undefined ? payload.reviewerNote : existing?.reviewerNote,
      textSnippet: blk.ex.slice(0, 120),
      markdown: `\`\`\`gloss\n${blk.rawBlock}\n\`\`\``,
      sentences: [{ num: blk.num, ex: blk.ex, tokens: blk.tokens, ft: blk.ft }],
      detectedScript: detectedLang,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
  }

  const { totalEntries } = upsertCorpusEntries(corpusPath, toUpsert);
  return { ok: true, savedCount: toUpsert.length, totalEntries, status: requestedStatus };
}

export function updateGlossCorpusEntry(
  key: string,
  patch: {
    status?: CorpusVerificationStatus;
    sourceDoc?: string;
    reviewerNote?: string;
    markdown?: string;
  },
): GlossCacheEntry {
  const corpusPath = getGlossCorpusPath();
  const existing = getCorpusEntryByKey(corpusPath, key);
  if (!existing) {
    throw new Error('找不到指定的語料條目。');
  }

  const now = new Date().toISOString();
  const next: GlossCacheEntry = {
    ...existing,
    status: resolveCorpusStatus(existing),
    updatedAt: now,
  };

  if (patch.sourceDoc !== undefined) {
    next.sourceDoc = String(patch.sourceDoc).trim() || existing.sourceDoc;
  }
  if (patch.reviewerNote !== undefined) {
    const trimmedNote = String(patch.reviewerNote).trim();
    next.reviewerNote = trimmedNote || undefined;
  }
  if (patch.markdown !== undefined) {
    const md = String(patch.markdown).trim();
    const parsed = parseGlossBlocksFromMarkdown(md);
    if (parsed.length === 0) {
      throw new Error('標註內容必須包含有效的 \\gla、\\glb 與 \\glc 行。');
    }
    next.sentences = parsed.map((b) => ({
      num: b.num,
      ex: b.ex,
      tokens: b.tokens,
      ft: b.ft,
    }));
    next.markdown = parsed.map((b) => `\`\`\`gloss\n${b.rawBlock}\n\`\`\``).join('\n\n');
    next.textSnippet = parsed[0].ex.slice(0, 120);
  }
  if (patch.status === 'verified' || patch.status === 'imported' || patch.status === 'draft') {
    next.status = patch.status;
    if (patch.status === 'verified') {
      next.verifiedAt = now;
    } else if (patch.status === 'draft') {
      next.verifiedAt = undefined;
    }
  }

  upsertCorpusEntries(corpusPath, [next]);

  // Automatically sync corrected/verified terminology rules into grammar_kb.json
  if (next.status === 'verified' && (patch.markdown !== undefined || patch.status === 'verified')) {
    try {
      const lang =
        next.lang === 'tibetan' || next.lang === 'sanskrit' || next.lang === 'tangut'
          ? (next.lang as GrammarLanguage)
          : undefined;
      syncVerifiedTermsToGrammarKb({
        oldSentences: patch.markdown !== undefined ? existing.sentences : undefined,
        newSentences: next.sentences || [],
        sourceDoc: next.sourceDoc,
        langOverride: lang,
        includeUnchangedCompounds: patch.status === 'verified' && patch.markdown === undefined,
      });
    } catch (err) {
      console.warn('[Corpus->KB Term Sync] non-fatal warning:', err);
    }
  }

  return next;
}

export function deleteGlossCorpusEntry(key: string): { ok: boolean; totalEntries: number } {
  const { deleted, totalEntries } = deleteCorpusEntryByKey(getGlossCorpusPath(), key);
  if (!deleted) {
    throw new Error('找不到指定的語料條目。');
  }
  return { ok: true, totalEntries };
}

function detectGlossBlockLang(text: string): GrammarLanguage {
  if (/[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(text)) return 'tangut';
  if (/[\u0F00-\u0FFF]/.test(text)) return 'tibetan';
  return 'sanskrit';
}

function makeCorpusKey(lang: GrammarLanguage, ex: string): string {
  return createHash('md5')
    .update(`${lang}:${ex}`)
    .digest('hex')
    .slice(0, 24);
}

/**
 * Live full-site synchronization when the user edits a paragraph's transcription
 * (`source`) or Leipzig gloss (`glossMarkdown`) inside the Reader.
 *
 * - Updates existing corpus entries in place (preserving scholarly interpretations &
 *   notes, migrating the key cleanly if `\ex` changed so no stale duplicate remains).
 * - Creates/updates entries as `verified` (human-proofread in the Reader) so the
 *   Tangut Corpus, Morpheme Concordance, Lexicon Lookup, and local gloss memory all
 *   reflect the correction immediately across the entire website.
 */
export function syncParagraphGlossToCorpus(params: {
  oldMarkdown?: string;
  newMarkdown?: string;
  oldSource?: string;
  newSource?: string;
  sourceDoc: string;
  status?: CorpusVerificationStatus;
  engine?: string;
  includeUnchangedCompounds?: boolean;
}): {
  syncedCount: number;
  updatedKeys: string[];
  removedStaleKeys: string[];
  totalEntries: number;
  syncedTermsCount: number;
  syncedTerms: string[];
} {
  const corpusPath = getGlossCorpusPath();
  const now = new Date().toISOString();
  const status: CorpusVerificationStatus = params.status || 'verified';
  const engine = params.engine || 'reader-manual-edit';
  const sourceDoc = (params.sourceDoc || '個人閱讀器標註語料').trim();

  const collectGlossMarkdown = (md?: string, src?: string): string => {
    const parts: string[] = [];
    if (md && md.trim()) parts.push(md.trim());
    if (src && /\\gla\b/.test(src) && /\\glc\b/.test(src)) {
      parts.push(src.trim());
    }
    return parts.join('\n\n');
  };

  const oldCombined = collectGlossMarkdown(params.oldMarkdown, params.oldSource);
  const newCombined = collectGlossMarkdown(params.newMarkdown, params.newSource);

  const oldBlocks = oldCombined ? parseGlossBlocksFromMarkdown(oldCombined) : [];
  const newBlocks = newCombined ? parseGlossBlocksFromMarkdown(newCombined) : [];

  const toUpsert: GlossCacheEntry[] = [];
  const updatedKeys: string[] = [];
  const removedStaleKeys: string[] = [];
  const newKeySet = new Set<string>();

  for (let i = 0; i < newBlocks.length; i++) {
    const blk = newBlocks[i];
    const lang = detectGlossBlockLang(blk.ex + blk.tokens.map((t) => t.gla).join(''));
    const newKey = makeCorpusKey(lang, blk.ex);
    newKeySet.add(newKey);

    let existing = getCorpusEntryByKey(corpusPath, newKey);

    // If the user fixed the transcription (\ex), migrate the old corpus entry seamlessly
    const oldBlk = oldBlocks[i];
    if (!existing && oldBlk) {
      const oldLang = detectGlossBlockLang(oldBlk.ex + oldBlk.tokens.map((t) => t.gla).join(''));
      const oldKey = makeCorpusKey(oldLang, oldBlk.ex);
      if (oldKey !== newKey) {
        const oldEntry = getCorpusEntryByKey(corpusPath, oldKey);
        if (oldEntry) {
          existing = oldEntry;
          deleteCorpusEntryByKey(corpusPath, oldKey);
          removedStaleKeys.push(oldKey);
        }
      }
    }

    toUpsert.push({
      key: newKey,
      lang,
      sourceDoc: existing?.sourceDoc || sourceDoc,
      status,
      engine,
      verifiedAt: status === 'verified' ? now : existing?.verifiedAt,
      reviewerNote: existing?.reviewerNote,
      interpretations: existing?.interpretations,
      parallels: existing?.parallels,
      textSnippet: blk.ex.slice(0, 120),
      markdown: `\`\`\`gloss\n${blk.rawBlock}\n\`\`\``,
      sentences: [{ num: blk.num, ex: blk.ex, tokens: blk.tokens, ft: blk.ft }],
      detectedScript: lang,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    });
    updatedKeys.push(newKey);
  }

  // Also handle transcription-only edits on non-gloss paragraphs whose exact source text
  // already exists as an `\ex` entry in the corpus.
  if (
    newBlocks.length === 0 &&
    params.oldSource &&
    params.newSource &&
    params.oldSource.trim() !== params.newSource.trim()
  ) {
    const oldTrim = params.oldSource.trim();
    const newTrim = params.newSource.trim();
    const oldLang = detectGlossBlockLang(oldTrim);
    const oldKey = makeCorpusKey(oldLang, oldTrim);
    const existing = getCorpusEntryByKey(corpusPath, oldKey);
    if (existing) {
      const newLang = detectGlossBlockLang(newTrim);
      const newKey = makeCorpusKey(newLang, newTrim);
      const updatedSentences = (existing.sentences || []).map((s, idx) =>
        idx === 0 ? { ...s, ex: newTrim } : s,
      );
      const updatedMarkdown = existing.markdown.replace(
        /^(\\ex\s+).*$/m,
        `$1${newTrim}`,
      );
      if (oldKey !== newKey) {
        deleteCorpusEntryByKey(corpusPath, oldKey);
        removedStaleKeys.push(oldKey);
      }
      toUpsert.push({
        ...existing,
        key: newKey,
        lang: newLang,
        status,
        engine,
        verifiedAt: status === 'verified' ? now : existing.verifiedAt,
        textSnippet: newTrim.slice(0, 120),
        markdown: updatedMarkdown,
        sentences: updatedSentences,
        updatedAt: now,
      });
      updatedKeys.push(newKey);
    }
  }

  // Clean up any leftover old keys that were renamed inside the same edit
  for (const oldBlk of oldBlocks) {
    const oldLang = detectGlossBlockLang(oldBlk.ex + oldBlk.tokens.map((t) => t.gla).join(''));
    const oldKey = makeCorpusKey(oldLang, oldBlk.ex);
    if (!newKeySet.has(oldKey) && !removedStaleKeys.includes(oldKey) && newBlocks.length > 0) {
      const res = deleteCorpusEntryByKey(corpusPath, oldKey);
      if (res.deleted) removedStaleKeys.push(oldKey);
    }
  }

  if (toUpsert.length === 0) {
    const stats = getCorpusStorageStats(corpusPath);
    return {
      syncedCount: 0,
      updatedKeys: [],
      removedStaleKeys,
      totalEntries: stats.totalEntries,
      syncedTermsCount: 0,
      syncedTerms: [],
    };
  }

  const { totalEntries } = upsertCorpusEntries(corpusPath, toUpsert);

  let syncedTermsCount = 0;
  let syncedTerms: string[] = [];
  if (status === 'verified' && newBlocks.length > 0) {
    try {
      const kbSync = syncVerifiedTermsToGrammarKb({
        oldSentences: oldBlocks.map((b) => ({ ex: b.ex, tokens: b.tokens })),
        newSentences: newBlocks.map((b) => ({ ex: b.ex, tokens: b.tokens })),
        sourceDoc,
        includeUnchangedCompounds: Boolean(params.includeUnchangedCompounds) || oldBlocks.length === 0,
      });
      syncedTermsCount = kbSync.syncedTermsCount;
      syncedTerms = kbSync.syncedTerms;
    } catch (err) {
      console.warn('[Reader->KB Term Sync] non-fatal warning:', err);
    }
  }

  return {
    syncedCount: toUpsert.length,
    updatedKeys,
    removedStaleKeys,
    totalEntries,
    syncedTermsCount,
    syncedTerms,
  };
}
