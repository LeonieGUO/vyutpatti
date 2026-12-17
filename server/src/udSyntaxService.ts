import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDataDir } from './storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ConlluToken {
  id: number;
  form: string;
  lemma: string;
  upos: string;
  xpos: string;
  feats: Record<string, string>;
  featsRaw: string;
  head: number;
  deprel: string;
  baseDeprel: string;
  deps: string;
  misc: Record<string, string>;
  miscRaw: string;
  gloss?: string;
  translit?: string;
}

export interface ConlluSentence {
  sentId: string;
  treebankId: string;
  subcorpus?: string;
  text: string;
  textLzh?: string;
  textEn?: string;
  textZh?: string;
  tokens: ConlluToken[];
  rawConllu: string;
}

export interface UdTreebankMeta {
  id: string;
  name: string;
  shortName: string;
  language: string;
  languageCode: string;
  family: string;
  description: string;
  source: 'builtin' | 'subcorpus' | 'custom';
  parentId?: string;
  sentenceCount: number;
  tokenCount: number;
}

export interface WordOrderMetric {
  key: string;
  label: string;
  shortLabel: string;
  leftLabel: string;
  rightLabel: string;
  leftCount: number;
  rightCount: number;
  total: number;
  leftPct: number;
  /** Which direction represents the named typological feature (e.g. OV = depBeforeHead, Postp = headBeforeDep) */
  featurePct: number;
  featureName: string;
}

export interface TreebankStats {
  treebankId: string;
  name: string;
  shortName: string;
  language: string;
  family: string;
  sentenceCount: number;
  tokenCount: number;
  lexicalTokenCount: number;
  avgSentenceLength: number;
  meanDependencyDistance: number;
  headFinalRatio: number;
  nonProjectiveSentenceCount: number;
  nonProjectiveRatio: number;
  uposDistribution: Array<{ tag: string; count: number; pct: number }>;
  deprelDistribution: Array<{ tag: string; count: number; pct: number }>;
  wordOrder: WordOrderMetric[];
  topCaseMarkers: Array<{
    form: string;
    translit?: string;
    gloss?: string;
    count: number;
    pct: number;
  }>;
  topVerbFrames: Array<{
    frame: string;
    count: number;
    pct: number;
  }>;
}

export interface GrewSearchMatch {
  sentId: string;
  treebankId: string;
  subcorpus?: string;
  text: string;
  textLzh?: string;
  textEn?: string;
  textZh?: string;
  tokens: ConlluToken[];
  rawConllu: string;
  matchedBindings: Array<Record<string, number>>;
  highlightedTokenIds: Record<number, string>;
}

export interface GrewSearchResponse {
  treebankId: string;
  queryMode: 'grew' | 'filter';
  query: string;
  totalSentencesScanned: number;
  matchedSentenceCount: number;
  totalMatchInstances: number;
  orderSummary?: {
    depBeforeHead: number;
    headBeforeDep: number;
    depBeforeHeadPct: number;
  };
  matches: GrewSearchMatch[];
  parseError?: string;
}

interface CustomTreebankManifestItem {
  id: string;
  name: string;
  shortName: string;
  language: string;
  languageCode: string;
  family: string;
  description: string;
  filename: string;
  createdAt: string;
}

interface BuiltinTreebankDef {
  id: string;
  filename: string;
  name: string;
  shortName: string;
  language: string;
  languageCode: string;
  family: string;
  description: string;
}

const BUILTIN_TREEBANKS: BuiltinTreebankDef[] = [
  {
    id: 'txg_mica',
    filename: 'txg_mica-ud-test.conllu',
    name: '西夏語 UD_Tangut-MiCA（全集）',
    shortName: '西夏語 (MiCA)',
    language: 'Tangut',
    languageCode: 'txg',
    family: 'Sino-Tibetan / Tangut',
    description: '收錄《法華經》第二十五品〈普門品〉（84 句）與《華嚴經》卷七十七（419 句）共 503 句完整 UD 依存樹。',
  },
  {
    id: 'lzh_kyoto',
    filename: 'lzh_kyoto-ud-test.conllu',
    name: '古漢語 UD_Classical_Chinese-Kyoto',
    shortName: '古漢語 (Kyoto)',
    language: 'Classical Chinese',
    languageCode: 'lzh',
    family: 'Sino-Tibetan / Sinitic',
    description: '京都大學古漢語 Universal Dependencies 樹庫（測試集），適合與西夏譯經對照漢藏語序差異。',
  },
  {
    id: 'zh_gsd',
    filename: 'zh_gsd-ud-test.conllu',
    name: '現代漢語 UD_Chinese-GSD',
    shortName: '現代漢語 (GSD)',
    language: 'Modern Chinese',
    languageCode: 'zh',
    family: 'Sino-Tibetan / Sinitic',
    description: '現代標準漢語 UD 樹庫（SVO 參照基準）。',
  },
  {
    id: 'sa_ufal',
    filename: 'sa_ufal-ud-test.conllu',
    name: '梵語 UD_Sanskrit-UFAL',
    shortName: '梵語 (UFAL)',
    language: 'Sanskrit',
    languageCode: 'sa',
    family: 'Indo-European / Indo-Aryan',
    description: '古典梵語 UD 樹庫，提供印度佛教原典 SOV 與格變系統跨語言參照。',
  },
  {
    id: 'pi_palicanon',
    filename: 'pi_palicanon-ud-test.conllu',
    name: '巴利語 UD_Pali-PaliCanon',
    shortName: '巴利語 (PaliCanon)',
    language: 'Pāli',
    languageCode: 'pi',
    family: 'Indo-European / Indo-Aryan',
    description: '巴利三藏 UD 樹庫，便於佛教經典跨語系句法對照。',
  },
];

function getBuiltinDataDir(): string {
  // Works from both server/dist/ and server/src/
  const candidate1 = path.resolve(__dirname, '../philology/ud-treebanks');
  if (fs.existsSync(candidate1)) return candidate1;
  const candidate2 = path.resolve(process.cwd(), 'server/philology/ud-treebanks');
  if (fs.existsSync(candidate2)) return candidate2;
  return candidate1;
}

function getCustomTreebanksDir(): string {
  const dir = path.join(getDataDir(), 'ud_treebanks');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getCustomManifestPath(): string {
  return path.join(getCustomTreebanksDir(), 'manifest.json');
}

function readCustomManifest(): CustomTreebankManifestItem[] {
  const p = getCustomManifestPath();
  if (!fs.existsSync(p)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeCustomManifest(items: CustomTreebankManifestItem[]): void {
  const p = getCustomManifestPath();
  fs.writeFileSync(p, JSON.stringify(items, null, 2), 'utf-8');
}

function parseKvField(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || raw === '_') return out;
  for (const part of raw.split('|')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      out[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
    }
  }
  return out;
}

export function inferTangutSubcorpus(sentId: string): string | undefined {
  if (/^lotus_sutra/i.test(sentId)) return 'lotus_sutra';
  if (/^avatamsaka_sutra/i.test(sentId)) return 'avatamsaka_sutra';
  return undefined;
}

/**
 * Parse a CoNLL-U string into structured sentences while keeping raw CoNLL-U blocks verbatim.
 */
export function parseConllu(content: string, treebankId: string): ConlluSentence[] {
  const sentences: ConlluSentence[] = [];
  const blocks = content.replace(/\r\n/g, '\n').split(/\n\n+/);

  let autoIdx = 0;
  for (const rawBlock of blocks) {
    const trimmed = rawBlock.trim();
    if (!trimmed) continue;

    const lines = trimmed.split('\n');
    let sentId = '';
    let text = '';
    let textLzh: string | undefined;
    let textEn: string | undefined;
    let textZh: string | undefined;
    const tokens: ConlluToken[] = [];

    for (const line of lines) {
      if (!line.trim()) continue;
      if (line.startsWith('#')) {
        const m = line.match(/^#\s*([a-zA-Z0-9_.-]+)\s*=\s*(.*)$/);
        if (m) {
          const k = m[1].toLowerCase();
          const v = m[2].trim();
          if (k === 'sent_id') sentId = v;
          else if (k === 'text') text = v;
          else if (k === 'text_lzh') textLzh = v;
          else if (k === 'text_en') textEn = v;
          else if (k === 'text_zh' || k === 'text_zh_hant' || k === 'text_zh_hans') textZh = v;
        }
        continue;
      }

      const cols = line.split('\t');
      if (cols.length < 10) continue;
      const idStr = cols[0].trim();
      // Skip multi-word token ranges (1-2) and enhanced empty nodes (1.1)
      if (!/^\d+$/.test(idStr)) continue;

      const id = Number(idStr);
      const head = /^\d+$/.test(cols[6].trim()) ? Number(cols[6].trim()) : 0;
      const deprel = cols[7].trim() || 'dep';
      const baseDeprel = deprel.split(':')[0];
      const feats = parseKvField(cols[5]);
      const misc = parseKvField(cols[9]);

      tokens.push({
        id,
        form: cols[1],
        lemma: cols[2],
        upos: cols[3],
        xpos: cols[4],
        feats,
        featsRaw: cols[5],
        head,
        deprel,
        baseDeprel,
        deps: cols[8],
        misc,
        miscRaw: cols[9],
        gloss: misc.Gloss || misc.gloss,
        translit: misc.LTranslit || misc.Translit || misc.translit,
      });
    }

    if (tokens.length === 0) continue;
    autoIdx++;
    if (!sentId) sentId = `${treebankId}_s${String(autoIdx).padStart(4, '0')}`;
    if (!text) text = tokens.map((t) => t.form).join('');

    sentences.push({
      sentId,
      treebankId,
      subcorpus: treebankId === 'txg_mica' ? inferTangutSubcorpus(sentId) : undefined,
      text,
      textLzh,
      textEn,
      textZh,
      tokens,
      rawConllu: trimmed,
    });
  }

  return sentences;
}

// Cached parsed treebanks (keyed by treebankId + file mtime)
const parsedCache = new Map<string, { mtimeMs: number; sentences: ConlluSentence[] }>();
const statsCache = new Map<string, { mtimeMs: number; stats: TreebankStats }>();

function loadRawTreebankFile(treebankId: string): {
  sentences: ConlluSentence[];
  mtimeMs: number;
  meta: Omit<UdTreebankMeta, 'sentenceCount' | 'tokenCount'>;
} | null {
  // Virtual Tangut subcorpora derived from txg_mica
  if (treebankId === 'txg_lotus' || treebankId === 'txg_avatamsaka') {
    const parent = loadRawTreebankFile('txg_mica');
    if (!parent) return null;
    const targetSub = treebankId === 'txg_lotus' ? 'lotus_sutra' : 'avatamsaka_sutra';
    const filtered = parent.sentences
      .filter((s) => s.subcorpus === targetSub)
      .map((s) => ({ ...s, treebankId }));
    return {
      sentences: filtered,
      mtimeMs: parent.mtimeMs,
      meta:
        treebankId === 'txg_lotus'
          ? {
              id: 'txg_lotus',
              name: '西夏《法華經》第二十五品〈普門品〉',
              shortName: '西夏《法華經》',
              language: 'Tangut',
              languageCode: 'txg',
              family: 'Sino-Tibetan / Tangut',
              description: '據陳炳應（1985）圖解本寫本轉錄，整合 Tak Wai Wong UD 標註（lotus_sutra_*）。',
              source: 'subcorpus',
              parentId: 'txg_mica',
            }
          : {
              id: 'txg_avatamsaka',
              name: '西夏《華嚴經》卷七十七',
              shortName: '西夏《華嚴經》',
              language: 'Tangut',
              languageCode: 'txg',
              family: 'Sino-Tibetan / Tangut',
              description: '據荒川慎太郎（2011）普林斯頓大學藏寫本轉錄（avatamsaka_sutra_*）。',
              source: 'subcorpus',
              parentId: 'txg_mica',
            },
    };
  }

  const builtin = BUILTIN_TREEBANKS.find((b) => b.id === treebankId);
  if (builtin) {
    const filePath = path.join(getBuiltinDataDir(), builtin.filename);
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    const cached = parsedCache.get(treebankId);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return {
        sentences: cached.sentences,
        mtimeMs: stat.mtimeMs,
        meta: {
          id: builtin.id,
          name: builtin.name,
          shortName: builtin.shortName,
          language: builtin.language,
          languageCode: builtin.languageCode,
          family: builtin.family,
          description: builtin.description,
          source: 'builtin',
        },
      };
    }
    const content = fs.readFileSync(filePath, 'utf-8');
    const sentences = parseConllu(content, treebankId);
    parsedCache.set(treebankId, { mtimeMs: stat.mtimeMs, sentences });
    return {
      sentences,
      mtimeMs: stat.mtimeMs,
      meta: {
        id: builtin.id,
        name: builtin.name,
        shortName: builtin.shortName,
        language: builtin.language,
        languageCode: builtin.languageCode,
        family: builtin.family,
        description: builtin.description,
        source: 'builtin',
      },
    };
  }

  // Custom user-uploaded treebank
  const customItems = readCustomManifest();
  const custom = customItems.find((c) => c.id === treebankId);
  if (!custom) return null;
  const filePath = path.join(getCustomTreebanksDir(), custom.filename);
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  const cached = parsedCache.get(treebankId);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return {
      sentences: cached.sentences,
      mtimeMs: stat.mtimeMs,
      meta: {
        id: custom.id,
        name: custom.name,
        shortName: custom.shortName,
        language: custom.language,
        languageCode: custom.languageCode,
        family: custom.family,
        description: custom.description,
        source: 'custom',
      },
    };
  }
  const content = fs.readFileSync(filePath, 'utf-8');
  const sentences = parseConllu(content, treebankId);
  parsedCache.set(treebankId, { mtimeMs: stat.mtimeMs, sentences });
  return {
    sentences,
    mtimeMs: stat.mtimeMs,
    meta: {
      id: custom.id,
      name: custom.name,
      shortName: custom.shortName,
      language: custom.language,
      languageCode: custom.languageCode,
      family: custom.family,
      description: custom.description,
      source: 'custom',
    },
  };
}

export function listUdTreebanks(): UdTreebankMeta[] {
  const ids = [
    'txg_mica',
    'txg_lotus',
    'txg_avatamsaka',
    'lzh_kyoto',
    'zh_gsd',
    'sa_ufal',
    'pi_palicanon',
    ...readCustomManifest().map((c) => c.id),
  ];

  const metas: UdTreebankMeta[] = [];
  for (const id of ids) {
    const loaded = loadRawTreebankFile(id);
    if (!loaded) continue;
    const tokenCount = loaded.sentences.reduce((sum, s) => sum + s.tokens.length, 0);
    metas.push({
      ...loaded.meta,
      sentenceCount: loaded.sentences.length,
      tokenCount,
    });
  }
  return metas;
}

export function getUdSentence(treebankId: string, sentId: string): ConlluSentence | null {
  const loaded = loadRawTreebankFile(treebankId);
  if (!loaded) return null;
  return loaded.sentences.find((s) => s.sentId === sentId) || null;
}

export function exportUdTreebankConllu(treebankId: string): { filename: string; content: string } | null {
  const loaded = loadRawTreebankFile(treebankId);
  if (!loaded) return null;
  return {
    filename: `${treebankId}.conllu`,
    content: `${loaded.sentences.map((s) => s.rawConllu).join('\n\n')}\n`,
  };
}

export function uploadCustomUdTreebank(params: {
  name: string;
  shortName?: string;
  language: string;
  languageCode?: string;
  family?: string;
  description?: string;
  conlluContent: string;
}): UdTreebankMeta {
  const content = String(params.conlluContent || '').trim();
  if (!content) {
    throw new Error('CoNLL-U 內容不可為空。');
  }
  const safeSlug =
    params.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 28) || 'custom';
  const id = `custom_${safeSlug}_${Date.now().toString(36).slice(-4)}`;
  const sentences = parseConllu(content, id);
  if (sentences.length === 0) {
    throw new Error('無法解析有效的 CoNLL-U 句法樹（請確認為標準 10 欄 Tab 分隔格式）。');
  }

  const filename = `${id}.conllu`;
  const dir = getCustomTreebanksDir();
  fs.writeFileSync(path.join(dir, filename), `${content}\n`, 'utf-8');

  const manifest = readCustomManifest();
  const item: CustomTreebankManifestItem = {
    id,
    name: params.name.trim(),
    shortName: (params.shortName || params.name).trim().slice(0, 24),
    language: params.language.trim() || 'Custom',
    languageCode: (params.languageCode || 'und').trim().slice(0, 8),
    family: (params.family || 'Custom / User Treebank').trim(),
    description:
      (params.description || '').trim() ||
      `使用者匯入之自訂 UD CoNLL-U 樹庫（${sentences.length} 句）。`,
    filename,
    createdAt: new Date().toISOString(),
  };
  manifest.push(item);
  writeCustomManifest(manifest);

  const stat = fs.statSync(path.join(dir, filename));
  parsedCache.set(id, { mtimeMs: stat.mtimeMs, sentences });

  return {
    id: item.id,
    name: item.name,
    shortName: item.shortName,
    language: item.language,
    languageCode: item.languageCode,
    family: item.family,
    description: item.description,
    source: 'custom',
    sentenceCount: sentences.length,
    tokenCount: sentences.reduce((s, x) => s + x.tokens.length, 0),
  };
}

export function deleteCustomUdTreebank(id: string): boolean {
  const manifest = readCustomManifest();
  const idx = manifest.findIndex((m) => m.id === id);
  if (idx < 0) return false;
  const target = manifest[idx];
  const filePath = path.join(getCustomTreebanksDir(), target.filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  manifest.splice(idx, 1);
  writeCustomManifest(manifest);
  parsedCache.delete(id);
  statsCache.delete(id);
  return true;
}

// =============================================================================
// Grew-match Pattern Compiler & Subgraph Matcher
// =============================================================================

interface NodeAttrConstraint {
  field: string;
  op: '=' | '!=' | '~' | '!~';
  values: string[];
  regex?: RegExp;
}

interface EdgeConstraint {
  headVar: string;
  depVar: string;
  deprels?: string[]; // undefined = any relation
  negated?: boolean;
}

interface OrderConstraint {
  leftVar: string;
  rightVar: string;
  immediate: boolean; // true for `<`, false for `<<`
}

interface ParsedGrewClause {
  vars: Set<string>;
  nodeConstraints: Map<string, NodeAttrConstraint[]>;
  edges: EdgeConstraint[];
  orders: OrderConstraint[];
}

interface ParsedGrewQuery {
  positive: ParsedGrewClause;
  withoutClauses: ParsedGrewClause[];
}

function parseSingleGrewClause(body: string): ParsedGrewClause {
  const vars = new Set<string>();
  const nodeConstraints = new Map<string, NodeAttrConstraint[]>();
  const edges: EdgeConstraint[] = [];
  const orders: OrderConstraint[] = [];

  const ensureVar = (v: string) => {
    vars.add(v);
    if (!nodeConstraints.has(v)) nodeConstraints.set(v, []);
  };

  // Split statements by `;` or newline (ignoring semicolons inside quotes)
  const rawStmts = body
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('%') && !s.startsWith('//'));

  for (const stmt of rawStmts) {
    // 1. Dependency edge: `H -[obj|obl]-> D` or `H -> D` or `H -[^punct]-> D`
    const edgeMatch = stmt.match(
      /^([A-Za-z_][A-Za-z0-9_]*)\s*-(?:\[([^\]]+)\])?->\s*([A-Za-z_][A-Za-z0-9_]*)$/,
    );
    if (edgeMatch) {
      const headVar = edgeMatch[1];
      const relSpec = (edgeMatch[2] || '').trim();
      const depVar = edgeMatch[3];
      ensureVar(headVar);
      ensureVar(depVar);

      let deprels: string[] | undefined;
      let negated = false;
      if (relSpec && relSpec !== '*') {
        let cleaned = relSpec;
        if (cleaned.startsWith('^') || cleaned.startsWith('!')) {
          negated = true;
          cleaned = cleaned.slice(1).trim();
        }
        deprels = cleaned
          .split('|')
          .map((r) => r.trim().replace(/^["']|["']$/g, ''))
          .filter(Boolean);
      }
      edges.push({ headVar, depVar, deprels, negated });
      continue;
    }

    // 2. Linear precedence: `A << B`, `A < B`, `A >> B`, `A > B`
    const ordMatch = stmt.match(
      /^([A-Za-z_][A-Za-z0-9_]*)\s*(<<|<|>>|>)\s*([A-Za-z_][A-Za-z0-9_]*)$/,
    );
    if (ordMatch) {
      const a = ordMatch[1];
      const op = ordMatch[2];
      const b = ordMatch[3];
      ensureVar(a);
      ensureVar(b);
      if (op === '<' || op === '<<') {
        orders.push({ leftVar: a, rightVar: b, immediate: op === '<' });
      } else {
        orders.push({ leftVar: b, rightVar: a, immediate: op === '>' });
      }
      continue;
    }

    // 3. Node constraint: `X [upos=VERB, gloss=/say|call/, lemma<>"_"]` or bare `X`
    const nodeMatch = stmt.match(/^([A-Za-z_][A-Za-z0-9_]*)(?:\s*\[([^\]]*)\])?$/);
    if (nodeMatch) {
      const varName = nodeMatch[1];
      ensureVar(varName);
      const attrBody = (nodeMatch[2] || '').trim();
      if (attrBody) {
        const parts = attrBody.split(',').map((p) => p.trim()).filter(Boolean);
        const list = nodeConstraints.get(varName)!;
        for (const p of parts) {
          const kv = p.match(/^([A-Za-z_][A-Za-z0-9_.]*)\s*(<>|!=|=~|!~|=)\s*(.+)$/);
          if (!kv) {
            // Bare feature presence like `[PronType]`
            list.push({ field: p, op: '!=', values: [''] });
            continue;
          }
          const field = kv[1].trim();
          const rawOp = kv[2];
          let rawVal = kv[3].trim();
          const isNeg = rawOp === '<>' || rawOp === '!=' || rawOp === '!~';

          // Regex literal `/.../`
          if (rawVal.startsWith('/') && rawVal.lastIndexOf('/') > 0) {
            const lastSlash = rawVal.lastIndexOf('/');
            const pattern = rawVal.slice(1, lastSlash);
            const flags = rawVal.slice(lastSlash + 1) || 'iu';
            list.push({
              field,
              op: isNeg ? '!~' : '~',
              values: [pattern],
              regex: new RegExp(pattern, flags),
            });
          } else {
            // Unquote and support `|` alternation
            rawVal = rawVal.replace(/^["']|["']$/g, '');
            const values = rawVal
              .split('|')
              .map((v) => v.trim().replace(/^["']|["']$/g, ''))
              .filter(Boolean);
            list.push({
              field,
              op: isNeg ? '!=' : '=',
              values,
            });
          }
        }
      }
      continue;
    }

    throw new Error(`無法解析 Grew 語句：「${stmt}」。請確認格式如 H [upos=VERB]; H -[obj]-> D; D << H`);
  }

  return { vars, nodeConstraints, edges, orders };
}

export function parseGrewQuery(rawQuery: string): ParsedGrewQuery {
  const q = rawQuery.trim();
  if (!q) {
    throw new Error('請輸入 Grew-match 檢索式，例如：pattern { H [upos=VERB]; D [upos=NOUN]; H -[obj]-> D }');
  }

  let positiveBody = '';
  const withoutBodies: string[] = [];

  const patternRe = /pattern\s*\{([^}]*)\}/gi;
  const withoutRe = /without\s*\{([^}]*)\}/gi;

  let m: RegExpExecArray | null;
  while ((m = patternRe.exec(q)) !== null) {
    positiveBody += `\n${m[1]}`;
  }
  while ((m = withoutRe.exec(q)) !== null) {
    withoutBodies.push(m[1]);
  }

  if (!positiveBody.trim()) {
    // Allow shorthand without explicit `pattern { ... }` wrapper
    positiveBody = q.replace(withoutRe, '');
  }

  const positive = parseSingleGrewClause(positiveBody);
  if (positive.vars.size === 0) {
    throw new Error('檢索式中至少需要一個節點變數（如 H [upos=VERB]）。');
  }

  const withoutClauses = withoutBodies
    .map((b) => parseSingleGrewClause(b))
    .filter((c) => c.vars.size > 0);

  return { positive, withoutClauses };
}

function getTokenFieldValue(tok: ConlluToken, field: string): string {
  const low = field.toLowerCase();
  if (low === 'form') return tok.form;
  if (low === 'lemma') return tok.lemma;
  if (low === 'upos' || low === 'pos') return tok.upos;
  if (low === 'xpos') return tok.xpos;
  if (low === 'deprel') return tok.deprel;
  if (low === 'basedeprel') return tok.baseDeprel;
  if (low === 'head') return String(tok.head);
  if (low === 'id') return String(tok.id);
  if (low === 'gloss') return tok.gloss || '';
  if (low === 'translit' || low === 'ltranslit') return tok.translit || '';
  if (low === 'feats') return tok.featsRaw;
  if (low === 'misc') return tok.miscRaw;
  // Direct FEATS lookup (e.g., PronType=Dem, Case=Erg) or MISC lookup
  if (tok.feats[field] !== undefined) return tok.feats[field];
  if (tok.misc[field] !== undefined) return tok.misc[field];
  return '';
}

function tokenMatchesConstraints(tok: ConlluToken, constraints: NodeAttrConstraint[]): boolean {
  for (const c of constraints) {
    const val = getTokenFieldValue(tok, c.field);
    if (c.op === '~' && c.regex) {
      if (!c.regex.test(val)) return false;
    } else if (c.op === '!~' && c.regex) {
      if (c.regex.test(val)) return false;
    } else if (c.op === '=') {
      const matched = c.values.some((v) => {
        if (c.field.toLowerCase() === 'deprel') {
          return val === v || tok.baseDeprel === v;
        }
        if (c.field.toLowerCase() === 'gloss' || c.field.toLowerCase() === 'translit') {
          return val.toLowerCase().includes(v.toLowerCase());
        }
        return val === v;
      });
      if (!matched) return false;
    } else if (c.op === '!=') {
      const matched = c.values.some((v) => {
        if (c.field.toLowerCase() === 'deprel') {
          return val === v || tok.baseDeprel === v;
        }
        return val === v;
      });
      if (matched) return false;
    }
  }
  return true;
}

function edgeMatches(headTok: ConlluToken, depTok: ConlluToken, edge: EdgeConstraint): boolean {
  if (depTok.head !== headTok.id) return false;
  if (!edge.deprels || edge.deprels.length === 0) return true;
  const hit = edge.deprels.some((r) => depTok.deprel === r || depTok.baseDeprel === r);
  return edge.negated ? !hit : hit;
}

function findClauseBindings(
  sent: ConlluSentence,
  clause: ParsedGrewClause,
  fixedBindings: Record<string, ConlluToken> = {},
  maxMatches = 20,
): Array<Record<string, ConlluToken>> {
  const varList = Array.from(clause.vars).filter((v) => !(v in fixedBindings));

  // Verify constraints on already-fixed variables first
  for (const [v, tok] of Object.entries(fixedBindings)) {
    const cList = clause.nodeConstraints.get(v);
    if (cList && !tokenMatchesConstraints(tok, cList)) return [];
  }

  // Precompute candidate tokens for each unbound variable
  const candidates = new Map<string, ConlluToken[]>();
  for (const v of varList) {
    const cList = clause.nodeConstraints.get(v) || [];
    const cands = sent.tokens.filter((t) => tokenMatchesConstraints(t, cList));
    if (cands.length === 0) return [];
    candidates.set(v, cands);
  }

  // Sort unbound variables by smallest candidate set first (MRV heuristic)
  varList.sort((a, b) => (candidates.get(a)!.length) - (candidates.get(b)!.length));

  const results: Array<Record<string, ConlluToken>> = [];
  const current: Record<string, ConlluToken> = { ...fixedBindings };
  const usedIds = new Set<number>(Object.values(fixedBindings).map((t) => t.id));

  const isConsistentPartial = (assignedVar: string): boolean => {
    for (const e of clause.edges) {
      if (e.headVar === assignedVar || e.depVar === assignedVar) {
        const h = current[e.headVar];
        const d = current[e.depVar];
        if (h && d && !edgeMatches(h, d, e)) return false;
      }
    }
    for (const o of clause.orders) {
      if (o.leftVar === assignedVar || o.rightVar === assignedVar) {
        const l = current[o.leftVar];
        const r = current[o.rightVar];
        if (l && r) {
          if (o.immediate ? r.id !== l.id + 1 : l.id >= r.id) return false;
        }
      }
    }
    return true;
  };

  // Validate edges/orders among fixedBindings when varList is empty
  if (varList.length === 0) {
    const okEdges = clause.edges.every((e) => {
      const h = current[e.headVar];
      const d = current[e.depVar];
      return Boolean(h && d && edgeMatches(h, d, e));
    });
    const okOrders = clause.orders.every((o) => {
      const l = current[o.leftVar];
      const r = current[o.rightVar];
      return Boolean(l && r && (o.immediate ? r.id === l.id + 1 : l.id < r.id));
    });
    return okEdges && okOrders ? [{ ...current }] : [];
  }

  const backtrack = (idx: number) => {
    if (results.length >= maxMatches) return;
    if (idx === varList.length) {
      results.push({ ...current });
      return;
    }
    const v = varList[idx];
    for (const tok of candidates.get(v)!) {
      if (usedIds.has(tok.id)) continue;
      current[v] = tok;
      usedIds.add(tok.id);
      if (isConsistentPartial(v)) {
        backtrack(idx + 1);
      }
      delete current[v];
      usedIds.delete(tok.id);
      if (results.length >= maxMatches) return;
    }
  };

  backtrack(0);
  return results;
}

export function searchUdTreebank(params: {
  treebankId: string;
  grewQuery?: string;
  headUpos?: string;
  depUpos?: string;
  deprel?: string;
  order?: 'any' | 'dep_before_head' | 'head_before_dep';
  keyword?: string;
  limit?: number;
}): GrewSearchResponse {
  const treebankId = params.treebankId || 'txg_mica';
  const loaded = loadRawTreebankFile(treebankId);
  if (!loaded) {
    throw new Error(`找不到指定的 UD 樹庫（${treebankId}）。`);
  }

  const limit = Math.min(Math.max(Number(params.limit) || 60, 1), 200);
  const keyword = (params.keyword || '').trim().toLowerCase();

  // Build effective Grew query either from user raw Grew syntax or structured filters
  let queryMode: 'grew' | 'filter' = 'grew';
  let effectiveQuery = (params.grewQuery || '').trim();

  if (!effectiveQuery) {
    queryMode = 'filter';
    const stmts: string[] = [];
    const hasArcFilter = Boolean(params.headUpos || params.depUpos || params.deprel || (params.order && params.order !== 'any'));
    if (hasArcFilter) {
      stmts.push(params.headUpos ? `H [upos=${params.headUpos}]` : 'H');
      stmts.push(params.depUpos ? `D [upos=${params.depUpos}]` : 'D');
      stmts.push(params.deprel ? `H -[${params.deprel}]-> D` : 'H -> D');
      if (params.order === 'dep_before_head') stmts.push('D << H');
      if (params.order === 'head_before_dep') stmts.push('H << D');
      effectiveQuery = `pattern { ${stmts.join('; ')} }`;
    }
  }

  let parsed: ParsedGrewQuery | null = null;
  if (effectiveQuery) {
    try {
      parsed = parseGrewQuery(effectiveQuery);
    } catch (err) {
      return {
        treebankId,
        queryMode,
        query: effectiveQuery,
        totalSentencesScanned: loaded.sentences.length,
        matchedSentenceCount: 0,
        totalMatchInstances: 0,
        matches: [],
        parseError: err instanceof Error ? err.message : 'Grew-match 語法解析失敗。',
      };
    }
  }

  let matchedSentenceCount = 0;
  let totalMatchInstances = 0;
  let depBeforeHead = 0;
  let headBeforeDep = 0;
  const matches: GrewSearchMatch[] = [];
  const primaryEdge = parsed?.positive.edges[0];

  for (const sent of loaded.sentences) {
    // Optional keyword pre-filter across surface, gloss, translit, parallel Chinese/English
    if (keyword) {
      const hay = [
        sent.sentId,
        sent.text,
        sent.textLzh || '',
        sent.textEn || '',
        sent.textZh || '',
        ...sent.tokens.map((t) => `${t.form} ${t.lemma} ${t.gloss || ''} ${t.translit || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(keyword)) continue;
    }

    if (!parsed) {
      // Pure keyword / browse mode
      matchedSentenceCount++;
      totalMatchInstances++;
      if (matches.length < limit) {
        matches.push({
          sentId: sent.sentId,
          treebankId: sent.treebankId,
          subcorpus: sent.subcorpus,
          text: sent.text,
          textLzh: sent.textLzh,
          textEn: sent.textEn,
          textZh: sent.textZh,
          tokens: sent.tokens,
          rawConllu: sent.rawConllu,
          matchedBindings: [],
          highlightedTokenIds: {},
        });
      }
      continue;
    }

    const posBindings = findClauseBindings(sent, parsed.positive, {}, 30);
    if (posBindings.length === 0) continue;

    // Filter out any bindings that match a `without { ... }` clause
    const validBindings =
      parsed.withoutClauses.length === 0
        ? posBindings
        : posBindings.filter((binding) =>
            parsed!.withoutClauses.every((wc) => {
              const sharedFixed: Record<string, ConlluToken> = {};
              for (const v of wc.vars) {
                if (binding[v]) sharedFixed[v] = binding[v];
              }
              return findClauseBindings(sent, wc, sharedFixed, 1).length === 0;
            }),
          );

    if (validBindings.length === 0) continue;

    matchedSentenceCount++;
    totalMatchInstances += validBindings.length;

    if (primaryEdge) {
      for (const b of validBindings) {
        const h = b[primaryEdge.headVar];
        const d = b[primaryEdge.depVar];
        if (h && d) {
          if (d.id < h.id) depBeforeHead++;
          else if (d.id > h.id) headBeforeDep++;
        }
      }
    }

    if (matches.length < limit) {
      const highlightedTokenIds: Record<number, string> = {};
      const serializedBindings = validBindings.map((b) => {
        const rec: Record<string, number> = {};
        for (const [varName, tok] of Object.entries(b)) {
          rec[varName] = tok.id;
          if (!highlightedTokenIds[tok.id]) {
            highlightedTokenIds[tok.id] = varName;
          }
        }
        return rec;
      });
      matches.push({
        sentId: sent.sentId,
        treebankId: sent.treebankId,
        subcorpus: sent.subcorpus,
        text: sent.text,
        textLzh: sent.textLzh,
        textEn: sent.textEn,
        textZh: sent.textZh,
        tokens: sent.tokens,
        rawConllu: sent.rawConllu,
        matchedBindings: serializedBindings,
        highlightedTokenIds,
      });
    }
  }

  const orderTotal = depBeforeHead + headBeforeDep;
  return {
    treebankId,
    queryMode,
    query: effectiveQuery || (keyword ? `keyword: ${keyword}` : '*'),
    totalSentencesScanned: loaded.sentences.length,
    matchedSentenceCount,
    totalMatchInstances,
    orderSummary:
      orderTotal > 0
        ? {
            depBeforeHead,
            headBeforeDep,
            depBeforeHeadPct: Math.round((depBeforeHead / orderTotal) * 1000) / 10,
          }
        : undefined,
    matches,
  };
}

// =============================================================================
// Typological & Comparative Syntax Statistics Engine
// =============================================================================

function isSentenceNonProjective(tokens: ConlluToken[]): boolean {
  const arcs: Array<[number, number]> = [];
  for (const t of tokens) {
    if (t.head === 0 || t.upos === 'PUNCT') continue;
    const a = Math.min(t.id, t.head);
    const b = Math.max(t.id, t.head);
    if (b - a > 1) arcs.push([a, b]);
  }
  for (let i = 0; i < arcs.length; i++) {
    const [a1, b1] = arcs[i];
    for (let j = i + 1; j < arcs.length; j++) {
      const [a2, b2] = arcs[j];
      if ((a1 < a2 && a2 < b1 && b1 < b2) || (a2 < a1 && a1 < b2 && b2 < b1)) {
        return true;
      }
    }
  }
  return false;
}

export function computeTreebankStats(treebankId: string): TreebankStats {
  const loaded = loadRawTreebankFile(treebankId);
  if (!loaded) {
    throw new Error(`找不到指定的 UD 樹庫（${treebankId}）。`);
  }
  const cached = statsCache.get(treebankId);
  if (cached && cached.mtimeMs === loaded.mtimeMs) {
    return cached.stats;
  }

  const sentences = loaded.sentences;
  let tokenCount = 0;
  let lexicalTokenCount = 0;
  let totalDepDist = 0;
  let depArcCount = 0;
  let headFinalArcs = 0;
  let nonProjectiveSentenceCount = 0;

  const uposCounts = new Map<string, number>();
  const deprelCounts = new Map<string, number>();
  const caseMarkerMap = new Map<string, { form: string; translit?: string; gloss?: string; count: number }>();
  const verbFrameCounts = new Map<string, number>();

  // 8 typological word-order counters: [depBeforeHead, headBeforeDep]
  const wo = {
    ov: [0, 0],
    sv: [0, 0],
    adp: [0, 0],
    amod: [0, 0],
    nmod: [0, 0],
    det: [0, 0],
    acl: [0, 0],
    aux: [0, 0],
  };

  for (const sent of sentences) {
    tokenCount += sent.tokens.length;
    if (isSentenceNonProjective(sent.tokens)) {
      nonProjectiveSentenceCount++;
    }
    const byId = new Map<number, ConlluToken>();
    for (const t of sent.tokens) byId.set(t.id, t);

    // Collect core arguments per verb for argument-frame stats
    const verbArgs = new Map<number, Set<string>>();

    for (const t of sent.tokens) {
      uposCounts.set(t.upos, (uposCounts.get(t.upos) || 0) + 1);
      if (t.upos !== 'PUNCT') {
        lexicalTokenCount++;
        deprelCounts.set(t.baseDeprel, (deprelCounts.get(t.baseDeprel) || 0) + 1);
      }

      if (t.head > 0 && t.upos !== 'PUNCT') {
        const headTok = byId.get(t.head);
        if (headTok) {
          const dist = Math.abs(t.id - headTok.id);
          totalDepDist += dist;
          depArcCount++;
          const depBeforeHead = t.id < headTok.id;
          if (depBeforeHead) headFinalArcs++;

          const rel = t.baseDeprel;
          const hPos = headTok.upos;

          if (rel === 'obj' && hPos === 'VERB') {
            wo.ov[depBeforeHead ? 0 : 1]++;
          } else if (rel === 'nsubj' && (hPos === 'VERB' || hPos === 'ADJ')) {
            wo.sv[depBeforeHead ? 0 : 1]++;
          } else if (rel === 'case' && (hPos === 'NOUN' || hPos === 'PRON' || hPos === 'PROPN')) {
            wo.adp[depBeforeHead ? 0 : 1]++;
          } else if (rel === 'amod' && hPos === 'NOUN') {
            wo.amod[depBeforeHead ? 0 : 1]++;
          } else if (rel === 'nmod' && hPos === 'NOUN') {
            wo.nmod[depBeforeHead ? 0 : 1]++;
          } else if (rel === 'det' && hPos === 'NOUN') {
            wo.det[depBeforeHead ? 0 : 1]++;
          } else if (rel === 'acl' && hPos === 'NOUN') {
            wo.acl[depBeforeHead ? 0 : 1]++;
          } else if (rel === 'aux' && hPos === 'VERB') {
            wo.aux[depBeforeHead ? 0 : 1]++;
          }

          if (rel === 'case') {
            const key = t.form;
            const prev = caseMarkerMap.get(key);
            if (prev) prev.count++;
            else {
              caseMarkerMap.set(key, {
                form: t.form,
                translit: t.translit,
                gloss: t.gloss,
                count: 1,
              });
            }
          }

          if (
            hPos === 'VERB' &&
            (rel === 'nsubj' ||
              rel === 'obj' ||
              rel === 'iobj' ||
              rel === 'obl' ||
              rel === 'xcomp' ||
              rel === 'ccomp' ||
              rel === 'advcl')
          ) {
            if (!verbArgs.has(headTok.id)) verbArgs.set(headTok.id, new Set());
            verbArgs.get(headTok.id)!.add(rel);
          }
        }
      }
    }

    for (const argSet of verbArgs.values()) {
      const frame = Array.from(argSet).sort().join(' + ');
      verbFrameCounts.set(frame, (verbFrameCounts.get(frame) || 0) + 1);
    }
  }

  const totalUpos = Math.max(tokenCount, 1);
  const totalDeprel = Math.max(lexicalTokenCount, 1);
  const totalCase = Array.from(caseMarkerMap.values()).reduce((s, c) => s + c.count, 0) || 1;
  const totalVerbFrames = Array.from(verbFrameCounts.values()).reduce((s, c) => s + c, 0) || 1;

  const mkMetric = (
    key: string,
    label: string,
    shortLabel: string,
    leftLabel: string,
    rightLabel: string,
    pair: number[],
    featureSide: 'left' | 'right',
    featureName: string,
  ): WordOrderMetric => {
    const leftCount = pair[0];
    const rightCount = pair[1];
    const total = leftCount + rightCount;
    const leftPct = total > 0 ? Math.round((leftCount / total) * 1000) / 10 : 0;
    const rightPct = total > 0 ? Math.round((rightCount / total) * 1000) / 10 : 0;
    return {
      key,
      label,
      shortLabel,
      leftLabel,
      rightLabel,
      leftCount,
      rightCount,
      total,
      leftPct,
      featurePct: featureSide === 'left' ? leftPct : rightPct,
      featureName,
    };
  };

  const stats: TreebankStats = {
    treebankId,
    name: loaded.meta.name,
    shortName: loaded.meta.shortName,
    language: loaded.meta.language,
    family: loaded.meta.family,
    sentenceCount: sentences.length,
    tokenCount,
    lexicalTokenCount,
    avgSentenceLength:
      sentences.length > 0 ? Math.round((tokenCount / sentences.length) * 10) / 10 : 0,
    meanDependencyDistance:
      depArcCount > 0 ? Math.round((totalDepDist / depArcCount) * 100) / 100 : 0,
    headFinalRatio:
      depArcCount > 0 ? Math.round((headFinalArcs / depArcCount) * 1000) / 10 : 0,
    nonProjectiveSentenceCount,
    nonProjectiveRatio:
      sentences.length > 0
        ? Math.round((nonProjectiveSentenceCount / sentences.length) * 1000) / 10
        : 0,
    uposDistribution: Array.from(uposCounts.entries())
      .map(([tag, count]) => ({
        tag,
        count,
        pct: Math.round((count / totalUpos) * 1000) / 10,
      }))
      .sort((a, b) => b.count - a.count),
    deprelDistribution: Array.from(deprelCounts.entries())
      .map(([tag, count]) => ({
        tag,
        count,
        pct: Math.round((count / totalDeprel) * 1000) / 10,
      }))
      .sort((a, b) => b.count - a.count),
    wordOrder: [
      mkMetric('ov', '賓動語序 (obj ↔ VERB)', 'OV', 'OV (賓前動後)', 'VO (動前賓後)', wo.ov, 'left', 'OV'),
      mkMetric('sv', '主謂語序 (nsubj ↔ VERB)', 'SV', 'SV (主前謂後)', 'VS (謂前主後)', wo.sv, 'left', 'SV'),
      mkMetric('adp', '介詞／格標記位置 (case ↔ NOUN)', '後置詞', 'Prep (前置詞)', 'Postp (後置格標記)', wo.adp, 'right', 'Postp (N-ADP)'),
      mkMetric('amod', '形容詞定語語序 (amod ↔ NOUN)', 'Adj-N', 'Adj-N (前修飾)', 'N-Adj (後修飾)', wo.amod, 'left', 'Adj-N'),
      mkMetric('nmod', '領屬名詞修飾語序 (nmod ↔ NOUN)', 'Gen-N', 'Gen-N (前修飾)', 'N-Gen (後修飾)', wo.nmod, 'left', 'Gen-N'),
      mkMetric('det', '指示詞語序 (det ↔ NOUN)', 'Dem-N', 'Dem-N (前修飾)', 'N-Dem (後修飾)', wo.det, 'left', 'Dem-N'),
      mkMetric('acl', '關係子句語序 (acl ↔ NOUN)', 'Rel-N', 'Rel-N (前修飾)', 'N-Rel (後修飾)', wo.acl, 'left', 'Rel-N'),
      mkMetric('aux', '助動詞語序 (aux ↔ VERB)', 'V-Aux', 'Aux-V (助動在前)', 'V-Aux (助動在後)', wo.aux, 'right', 'V-Aux'),
    ],
    topCaseMarkers: Array.from(caseMarkerMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 18)
      .map((c) => ({
        ...c,
        pct: Math.round((c.count / totalCase) * 1000) / 10,
      })),
    topVerbFrames: Array.from(verbFrameCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([frame, count]) => ({
        frame,
        count,
        pct: Math.round((count / totalVerbFrames) * 1000) / 10,
      })),
  };

  statsCache.set(treebankId, { mtimeMs: loaded.mtimeMs, stats });
  return stats;
}

export function compareUdTreebanks(idA: string, idB: string) {
  const a = computeTreebankStats(idA);
  const b = computeTreebankStats(idB);

  const uposKeys = Array.from(
    new Set([...a.uposDistribution.map((x) => x.tag), ...b.uposDistribution.map((x) => x.tag)]),
  );
  const mapA = new Map(a.uposDistribution.map((x) => [x.tag, x]));
  const mapB = new Map(b.uposDistribution.map((x) => [x.tag, x]));
  const uposDiff = uposKeys
    .map((tag) => {
      const va = mapA.get(tag) || { count: 0, pct: 0 };
      const vb = mapB.get(tag) || { count: 0, pct: 0 };
      return {
        tag,
        countA: va.count,
        pctA: va.pct,
        countB: vb.count,
        pctB: vb.pct,
        deltaPct: Math.round((va.pct - vb.pct) * 10) / 10,
      };
    })
    .sort((x, y) => y.pctA + y.pctB - (x.pctA + x.pctB));

  const depKeys = Array.from(
    new Set([
      ...a.deprelDistribution.slice(0, 22).map((x) => x.tag),
      ...b.deprelDistribution.slice(0, 22).map((x) => x.tag),
    ]),
  );
  const depMapA = new Map(a.deprelDistribution.map((x) => [x.tag, x]));
  const depMapB = new Map(b.deprelDistribution.map((x) => [x.tag, x]));
  const deprelDiff = depKeys
    .map((tag) => {
      const va = depMapA.get(tag) || { count: 0, pct: 0 };
      const vb = depMapB.get(tag) || { count: 0, pct: 0 };
      return {
        tag,
        countA: va.count,
        pctA: va.pct,
        countB: vb.count,
        pctB: vb.pct,
        deltaPct: Math.round((va.pct - vb.pct) * 10) / 10,
      };
    })
    .sort((x, y) => y.pctA + y.pctB - (x.pctA + x.pctB));

  return { a, b, uposDiff, deprelDiff };
}

export function getCrossLinguisticUdMatrix(): {
  treebanks: TreebankStats[];
  metrics: Array<{ key: string; label: string; featureName: string }>;
} {
  const metas = listUdTreebanks();
  // Include top-level languages + custom treebanks (exclude subcorpora from top-level typology matrix, or let UI toggle them)
  const primaryIds = metas
    .filter((m) => m.source !== 'subcorpus')
    .map((m) => m.id);
  const treebanks = primaryIds.map((id) => computeTreebankStats(id));
  const metrics =
    treebanks[0]?.wordOrder.map((w) => ({
      key: w.key,
      label: w.label,
      featureName: w.featureName,
    })) || [];
  return { treebanks, metrics };
}
