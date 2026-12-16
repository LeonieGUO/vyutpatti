import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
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
    title: '趨向前綴（完成體 PFV / 祈使 IMP）',
    patterns: ['𗼱', '𗷸', '𘂆', '𗾼', '𗅋', '𗹙', '𗍊', '𗡼', '𗨜', '𘃡', '𗿮', '𗆟'],
    rule: '動詞前綴 𗼱(a-, 向上/PFV)、𗷸(nja-, 向下/PFV)、𘂆(kji-, 向內/PFV)、𗾼(wji-, 向外/PFV)、𗅋(dja-, 向彼/PFV)、𗹙(rji-, 朝向/PFV) 標記空間趨向與完成體(PFV)或祈使(IMP)，依語境標 DIR/PFV- 或 IMP-。',
    glossTag: 'PFV',
    source: 'Built-in Tangut Baseline',
  },
  {
    id: 'tgt-case',
    language: 'tangut',
    category: 'case_marker',
    title: '常用格助詞',
    patterns: ['𗤋', '𗫂', '𘀆', '𗭊', '𗗙', '𗑗'],
    rule: '𗤋(dzjɨj) 施格/工具格 ERG/INS；𗫂(ʔjɨj) 屬格 GEN；𘀆(ʔjij) 受格/與格 ACC/DAT；𗭊(da) 處格 LOC；𗗙(tja) 主題 TOP。',
    glossTag: 'ERG/GEN/ACC',
    source: 'Built-in Tangut Baseline',
  },
  {
    id: 'tgt-agr',
    language: 'tangut',
    category: 'person_agreement',
    title: '動詞人稱一致後綴',
    patterns: ['𗧯', '𗟲', '𗢭'],
    rule: '𗧯(ŋa) 1SG、𗟲(na) 2SG、𗢭(nji) 1PL/2PL 置於動詞後表主語或賓語人稱一致（多伴隨動詞 B 詞幹）。',
    glossTag: '1SG/2SG/PL',
    source: 'Built-in Tangut Baseline',
  },
  {
    id: 'tgt-neg',
    language: 'tangut',
    category: 'negation_modality',
    title: '否定詞與禁止詞',
    patterns: ['𗤓', '𗹦', '𗠁'],
    rule: '𗤓(mji) 一般否定 NEG；𗹦(mjɨ) 非完成/恆常否定 NEG；𗠁(tjɨ) 禁止祈使 PROH。',
    glossTag: 'NEG/PROH',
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

export function getGrammarKb(): GrammarKbRecord {
  const filePath = getGrammarKbPath();
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<GrammarKbRecord>;
      if (Array.isArray(parsed.rules)) {
        return {
          version: parsed.version || '1.0',
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          sources: Array.isArray(parsed.sources) ? parsed.sources : [],
          rules: parsed.rules,
        };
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

export function saveGrammarKb(kb: GrammarKbRecord): GrammarKbRecord {
  const filePath = getGrammarKbPath();
  const next: GrammarKbRecord = {
    ...kb,
    updatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf-8');
  return next;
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

  // 1. Pattern-matched rules first (highest relevance to this exact passage)
  for (const r of candidates) {
    if (selected.length >= maxRules) break;
    if (r.patterns && r.patterns.some((p) => p && text.includes(p))) {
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

// --- Permanent Curated Gloss Corpus vs. Ephemeral Runtime AI Cache ---

const RUNTIME_CACHE_MAX_ENTRIES = 2000;
const DRAFT_DEFAULT_SOURCES = new Set(['', '工作台即時標註', '個人閱讀器標註語料']);

export function resolveCorpusStatus(entry: Partial<GlossCacheEntry>): CorpusVerificationStatus {
  if (entry.status === 'verified' || entry.status === 'imported' || entry.status === 'draft') {
    return entry.status;
  }
  const src = (entry.sourceDoc || '').trim();
  if (DRAFT_DEFAULT_SOURCES.has(src)) {
    return 'draft';
  }
  return 'imported';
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

function loadGlossCorpusMap(): Record<string, GlossCacheEntry> {
  return loadJsonEntryMap(getGlossCorpusPath());
}

/**
 * Permanent curated corpus saver — NEVER silently evicts or truncates entries!
 */
function saveGlossCorpusMap(map: Record<string, GlossCacheEntry>): void {
  const filePath = getGlossCorpusPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(map, null, 2), 'utf-8');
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
  if (entries.length > RUNTIME_CACHE_MAX_ENTRIES) {
    entries.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const trimmed: Record<string, GlossCacheEntry> = {};
    for (const e of entries.slice(0, RUNTIME_CACHE_MAX_ENTRIES)) {
      trimmed[e.key] = e;
    }
    fs.writeFileSync(filePath, JSON.stringify(trimmed, null, 2), 'utf-8');
    return;
  }
  fs.writeFileSync(filePath, JSON.stringify(map, null, 2), 'utf-8');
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
 * Looks up an exact-text gloss hit: checks permanent corpus FIRST (verified/imported),
 * then falls back to ephemeral runtime cache (gloss_runtime_cache.json).
 */
export function lookupGlossCache(key: string): GlossCacheEntry | null {
  const corpus = loadGlossCorpusMap();
  if (corpus[key]) {
    const entry = corpus[key];
    return { ...entry, status: resolveCorpusStatus(entry) };
  }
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
 * (`verified` first, then `imported`). Unverified `draft` entries and ephemeral runtime cache
 * are strictly excluded to prevent philological Error Propagation!
 */
export function extractPersonalGlossHints(text: string, maxItems = 12): string {
  const map = loadGlossCorpusMap();
  const entries = Object.values(map);
  if (entries.length === 0) return '';

  const trusted: Array<{ entry: GlossCacheEntry; rank: number }> = [];
  for (const e of entries) {
    const st = resolveCorpusStatus(e);
    if (st === 'verified') {
      trusted.push({ entry: e, rank: 0 });
    } else if (st === 'imported') {
      trusted.push({ entry: e, rank: 1 });
    }
    // 'draft' is intentionally skipped!
  }
  if (trusted.length === 0) return '';

  // Prioritize human-verified gold entries first, then newest updatedAt
  trusted.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    return (b.entry.updatedAt || '').localeCompare(a.entry.updatedAt || '');
  });

  const matched = new Map<string, string>();
  for (const { entry } of trusted) {
    if (matched.size >= maxItems) break;
    for (const s of entry.sentences || []) {
      for (const tok of s.tokens || []) {
        if (matched.size >= maxItems) break;
        const form = tok.gla?.replace(/[།༎।॥,.;:]+$/g, '').trim();
        if (!form || form.length < 2) continue;
        if (text.includes(form) && tok.glc && tok.glc !== '—' && !matched.has(form)) {
          matched.set(form, tok.glc);
        }
      }
    }
  }
  if (matched.size === 0) return '';
  return `【已審定個人語料慣例】${Array.from(matched.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join(' | ')}`;
}

export function listGlossCorpus(params?: {
  lang?: string;
  query?: string;
  source?: string;
  status?: 'all' | CorpusVerificationStatus;
  limit?: number;
  offset?: number;
}): {
  totalEntries: number;
  totalSentences: number;
  filteredEntries: number;
  statusCounts: { all: number; verified: number; imported: number; draft: number };
  sources: Array<{ name: string; count: number }>;
  entries: GlossCacheEntry[];
} {
  const map = loadGlossCorpusMap();
  const all = Object.values(map).map((e) => ({
    ...e,
    status: resolveCorpusStatus(e),
  }));
  const langFilter = (params?.lang || '').trim().toLowerCase();
  const sourceFilter = (params?.source || '').trim();
  const statusFilter = (params?.status || 'all').trim().toLowerCase();
  const q = (params?.query || '').trim().toLowerCase();

  const langScoped = langFilter && langFilter !== 'all'
    ? all.filter((e) => (e.lang || e.detectedScript || '').toLowerCase().includes(langFilter))
    : all;

  const sourceCountMap = new Map<string, number>();
  const statusCounts = { all: langScoped.length, verified: 0, imported: 0, draft: 0 };
  let totalSentences = 0;
  for (const e of langScoped) {
    totalSentences += Array.isArray(e.sentences) ? e.sentences.length : 0;
    const st = resolveCorpusStatus(e);
    statusCounts[st] += 1;
    const src = (e.sourceDoc || '工作台即時標註').trim();
    sourceCountMap.set(src, (sourceCountMap.get(src) || 0) + 1);
  }

  let filtered = langScoped;
  if (statusFilter === 'verified' || statusFilter === 'imported' || statusFilter === 'draft') {
    filtered = filtered.filter((e) => e.status === statusFilter);
  }
  if (sourceFilter && sourceFilter !== 'all') {
    filtered = filtered.filter((e) => (e.sourceDoc || '工作台即時標註').trim() === sourceFilter);
  }
  if (q) {
    filtered = filtered.filter((e) => {
      if ((e.textSnippet || '').toLowerCase().includes(q)) return true;
      if ((e.sourceDoc || '').toLowerCase().includes(q)) return true;
      if ((e.reviewerNote || '').toLowerCase().includes(q)) return true;
      if ((e.markdown || '').toLowerCase().includes(q)) return true;
      for (const s of e.sentences || []) {
        if ((s.ex || '').toLowerCase().includes(q) || (s.ft || '').toLowerCase().includes(q)) {
          return true;
        }
        for (const t of s.tokens || []) {
          if (
            (t.gla || '').toLowerCase().includes(q) ||
            (t.glb || '').toLowerCase().includes(q) ||
            (t.glc || '').toLowerCase().includes(q)
          ) {
            return true;
          }
        }
      }
      return false;
    });
  }

  filtered.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

  const offset = Math.max(0, Number(params?.offset) || 0);
  const limit = Math.min(200, Math.max(1, Number(params?.limit) || 40));

  return {
    totalEntries: langScoped.length,
    totalSentences,
    filteredEntries: filtered.length,
    statusCounts,
    sources: Array.from(sourceCountMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    entries: filtered.slice(offset, offset + limit),
  };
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

  const map = loadGlossCorpusMap();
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
  let savedCount = 0;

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
    const existing = map[key];
    // Protect human-verified gold entries from accidental downgrade back to draft
    const finalStatus: CorpusVerificationStatus =
      existing && resolveCorpusStatus(existing) === 'verified' && requestedStatus === 'draft'
        ? 'verified'
        : requestedStatus;

    map[key] = {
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
    };
    savedCount++;
  }

  saveGlossCorpusMap(map);
  return { ok: true, savedCount, totalEntries: Object.keys(map).length, status: requestedStatus };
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
  const map = loadGlossCorpusMap();
  const existing = map[key];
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

  map[key] = next;
  saveGlossCorpusMap(map);
  return next;
}

export function deleteGlossCorpusEntry(key: string): { ok: boolean; totalEntries: number } {
  const map = loadGlossCorpusMap();
  if (!map[key]) {
    throw new Error('找不到指定的語料條目。');
  }
  delete map[key];
  saveGlossCorpusMap(map);
  return { ok: true, totalEntries: Object.keys(map).length };
}
