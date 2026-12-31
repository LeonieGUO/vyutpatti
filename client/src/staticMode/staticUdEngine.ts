import type { ConlluSentence, ConlluToken } from '../types';
import { webdataUrl } from '../generated/projectStats';

export type UdTreebankId = 'txg_mica' | 'lzh_kyoto' | 'zh_gsd' | 'sa_ufal' | 'pi_palicanon';

export interface StaticUdMeta {
  id: UdTreebankId;
  file: string;
  zh: string;
  en: string;
  family: string;
}

export const STATIC_UD_TREEBANKS: StaticUdMeta[] = [
  { id: 'txg_mica', file: 'ud/txg_mica.conllu.gz', zh: '西夏語 UD_Tangut-MiCA (503)', en: 'Tangut UD_Tangut-MiCA (503)', family: 'Sino-Tibetan / Tangut' },
  { id: 'lzh_kyoto', file: 'ud/lzh_kyoto.conllu.gz', zh: '古漢語 UD_Classical_Chinese', en: 'Classical Chinese (Kyoto)', family: 'Sino-Tibetan / Sinitic' },
  { id: 'zh_gsd', file: 'ud/zh_gsd.conllu.gz', zh: '現代漢語 UD_Chinese-GSD', en: 'Modern Chinese (GSD)', family: 'Sino-Tibetan / Sinitic' },
  { id: 'sa_ufal', file: 'ud/sa_ufal.conllu.gz', zh: '梵語 UD_Sanskrit-UFAL', en: 'Sanskrit (UFAL)', family: 'Indo-European / Indo-Aryan' },
  { id: 'pi_palicanon', file: 'ud/pi_palicanon.conllu.gz', zh: '巴利語 UD_Pali-PaliCanon', en: 'Pāli (PaliCanon)', family: 'Indo-European / Indo-Aryan' },
];

export const GREW_PRESETS: Array<{ zh: string; en: string; query: string }> = [
  { zh: 'OV 動詞論元 (obj)', en: 'OV Direct Object', query: 'pattern { H [upos=VERB]; D [upos=NOUN|PRON]; H -[obj]-> D }' },
  { zh: '後置格標記 (N-ADP)', en: 'Postpositional Case', query: 'pattern { N [upos=NOUN|PRON]; P [upos=ADP]; N -[case]-> P }' },
  { zh: '形容詞修飾 (amod)', en: 'Adjectival Modifier', query: 'pattern { N [upos=NOUN]; A [upos=ADJ]; N -[amod]-> A }' },
  { zh: '領屬修飾 (nmod)', en: 'Genitive / Nominal Mod', query: 'pattern { H [upos=NOUN]; M [upos=NOUN|PRON]; H -[nmod]-> M }' },
  { zh: '斜格論元 + 格標記', en: 'Oblique + Case', query: 'pattern { V [upos=VERB]; O [upos=NOUN|PRON]; C [upos=ADP]; V -[obl]-> O; O -[case]-> C }' },
  { zh: '副詞從句 (advcl)', en: 'Adverbial Clause', query: 'pattern { V [upos=VERB]; S [upos=VERB]; V -[advcl]-> S }' },
  { zh: '關係子句 (acl)', en: 'Relative Clause', query: 'pattern { N [upos=NOUN]; V [upos=VERB]; N -[acl]-> V }' },
  { zh: '指示詞語序 (det)', en: 'Determiner Order', query: 'pattern { N [upos=NOUN]; D [upos=DET]; N -[det]-> D }' },
];

function parseKv(raw: string): Record<string, string> {
  if (!raw || raw === '_') return {};
  const out: Record<string, string> = {};
  for (const part of raw.split('|')) {
    const eq = part.indexOf('=');
    if (eq > 0) out[part.slice(0, eq)] = part.slice(eq + 1);
  }
  return out;
}

export function parseConllu(content: string, treebankId: string): ConlluSentence[] {
  const blocks = content.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  const sentences: ConlluSentence[] = [];
  let seq = 0;
  for (const rawBlock of blocks) {
    const lines = rawBlock.split('\n').filter((l) => l.trim().length > 0);
    if (!lines.length) continue;
    seq += 1;
    let sentId = `${treebankId}#${seq}`;
    let text = '';
    let textLzh: string | undefined;
    let textEn: string | undefined;
    let textZh: string | undefined;
    const tokens: ConlluToken[] = [];

    for (const line of lines) {
      if (line.startsWith('#')) {
        const m = line.match(/^#\s*([A-Za-z0-9_.-]+)\s*=\s*(.*)$/);
        if (!m) continue;
        const k = m[1].toLowerCase();
        const v = m[2].trim();
        if (k === 'sent_id') sentId = v;
        else if (k === 'text') text = v;
        else if (k === 'text_lzh' || k === 'text_zh_lzh') textLzh = v;
        else if (k === 'text_en') textEn = v;
        else if (k === 'text_zh') textZh = v;
        continue;
      }
      const cols = line.split('\t');
      if (cols.length < 10) continue;
      if (!/^\d+$/.test(cols[0])) continue;
      const id = Number(cols[0]);
      const head = /^\d+$/.test(cols[6]) ? Number(cols[6]) : 0;
      const misc = parseKv(cols[9]);
      tokens.push({
        id,
        form: cols[1],
        lemma: cols[2],
        upos: cols[3],
        xpos: cols[4],
        feats: parseKv(cols[5]),
        featsRaw: cols[5],
        head,
        deprel: cols[7],
        baseDeprel: cols[7].split(':')[0],
        deps: cols[8],
        misc,
        miscRaw: cols[9],
        translit: misc.Translit || misc.LTranslit,
        gloss: misc.Gloss || misc.GlossEn,
      });
    }
    if (!tokens.length) continue;
    if (!text) text = tokens.map((t) => t.form).join(' ');
    const subcorpus =
      treebankId === 'txg_mica'
        ? /lotus|fahuajing|pumen/i.test(sentId)
          ? '《法華經·普門品》'
          : '《華嚴經·卷七十七》'
        : undefined;
    sentences.push({ sentId, treebankId, subcorpus, text, textLzh, textEn, textZh, tokens, rawConllu: rawBlock.trim() });
  }
  return sentences;
}

const treebankCache = new Map<UdTreebankId, ConlluSentence[]>();

export async function loadStaticUdTreebank(id: UdTreebankId): Promise<ConlluSentence[]> {
  const hit = treebankCache.get(id);
  if (hit) return hit;
  const meta = STATIC_UD_TREEBANKS.find((t) => t.id === id);
  if (!meta) throw new Error(`Unknown treebank: ${id}`);
  const res = await fetch(webdataUrl(meta.file));
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${meta.file}`);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let text: string;
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    text = await new Response(stream).text();
  } else {
    text = new TextDecoder().decode(bytes);
  }
  const parsed = parseConllu(text, id);
  treebankCache.set(id, parsed);
  return parsed;
}

interface NodeConstraint {
  field: string;
  values: string[];
  negated: boolean;
}

interface EdgeConstraint {
  headVar: string;
  depVar: string;
  rels: string[];
}

interface ParsedClause {
  nodes: Record<string, NodeConstraint[]>;
  edges: EdgeConstraint[];
}

function parseClause(body: string): ParsedClause {
  const nodes: Record<string, NodeConstraint[]> = {};
  const edges: EdgeConstraint[] = [];
  for (const stmt of body.split(';').map((s) => s.trim()).filter(Boolean)) {
    const edgeM = stmt.match(/^([A-Za-z_]\w*)\s*-\[\s*([^\]]*)\s*\]->\s*([A-Za-z_]\w*)$/);
    if (edgeM) {
      const rels = edgeM[2].trim() ? edgeM[2].split('|').map((r) => r.trim()) : [];
      edges.push({ headVar: edgeM[1], depVar: edgeM[3], rels });
      if (!nodes[edgeM[1]]) nodes[edgeM[1]] = [];
      if (!nodes[edgeM[3]]) nodes[edgeM[3]] = [];
      continue;
    }
    const nodeM = stmt.match(/^([A-Za-z_]\w*)\s*\[\s*([^\]]*)\s*\]$/);
    if (nodeM) {
      const list = nodes[nodeM[1]] || [];
      for (const expr of nodeM[2].split(',').map((s) => s.trim()).filter(Boolean)) {
        const cm = expr.match(/^([A-Za-z_][\w.]*)\s*(!?=)\s*(.+)$/);
        if (cm) {
          list.push({
            field: cm[1].toLowerCase(),
            negated: cm[2] === '!=',
            values: cm[3].split('|').map((v) => v.trim().replace(/^["']|["']$/g, '')),
          });
        }
      }
      nodes[nodeM[1]] = list;
    }
  }
  return { nodes, edges };
}

function tokMatches(tok: ConlluToken, cs: NodeConstraint[]): boolean {
  for (const c of cs) {
    const val =
      c.field === 'upos' ? tok.upos : c.field === 'lemma' ? tok.lemma : c.field === 'form' ? tok.form : c.field === 'deprel' ? tok.baseDeprel : tok.feats[c.field] || '';
    const hit = c.values.includes(val);
    if (c.negated ? hit : !hit) return false;
  }
  return true;
}

function findBindings(tokens: ConlluToken[], clause: ParsedClause): Array<Record<string, ConlluToken>> {
  const vars = Object.keys(clause.nodes);
  if (!vars.length) return [];
  const results: Array<Record<string, ConlluToken>> = [];
  const cur: Record<string, ConlluToken> = {};

  const backtrack = (idx: number) => {
    if (results.length >= 6) return;
    if (idx === vars.length) {
      for (const e of clause.edges) {
        const h = cur[e.headVar];
        const d = cur[e.depVar];
        if (!h || !d || d.head !== h.id) return;
        if (e.rels.length && !e.rels.includes(d.baseDeprel) && !e.rels.includes(d.deprel)) return;
      }
      results.push({ ...cur });
      return;
    }
    const v = vars[idx];
    const cs = clause.nodes[v];
    for (const tok of tokens) {
      if (!tokMatches(tok, cs)) continue;
      if (Object.values(cur).some((t) => t.id === tok.id)) continue;
      cur[v] = tok;
      backtrack(idx + 1);
      delete cur[v];
    }
  };
  backtrack(0);
  return results;
}

export interface StaticGrewMatch {
  sentence: ConlluSentence;
  highlightedTokenIds: Record<number, string>;
}

export function runStaticGrewSearch(sentences: ConlluSentence[], query: string, textFilter: string) {
  const patM = query.match(/pattern\s*\{([^}]*)\}/i);
  const clause = patM ? parseClause(patM[1]) : null;
  const tf = textFilter.trim().toLowerCase();
  const matches: StaticGrewMatch[] = [];
  let depBefore = 0;
  let headBefore = 0;

  for (const s of sentences) {
    if (tf && !`${s.sentId} ${s.text} ${s.textZh || ''} ${s.textLzh || ''} ${s.textEn || ''}`.toLowerCase().includes(tf)) {
      continue;
    }
    if (!clause || !Object.keys(clause.nodes).length) {
      matches.push({ sentence: s, highlightedTokenIds: {} });
      continue;
    }
    const bindings = findBindings(s.tokens, clause);
    if (!bindings.length) continue;
    const highlightedTokenIds: Record<number, string> = {};
    for (const [k, tok] of Object.entries(bindings[0])) highlightedTokenIds[tok.id] = k;
    for (const b of bindings) {
      for (const e of clause.edges) {
        const h = b[e.headVar];
        const d = b[e.depVar];
        if (h && d) {
          if (d.id < h.id) depBefore += 1;
          else headBefore += 1;
        }
      }
    }
    matches.push({ sentence: s, highlightedTokenIds });
  }
  const orderTotal = depBefore + headBefore;
  return {
    matches,
    orderSummary: orderTotal > 0 ? { depBefore, headBefore, pct: Math.round((depBefore / orderTotal) * 100) } : null,
  };
}

function pct(a: number, b: number): number {
  return a + b > 0 ? Math.round((a / (a + b)) * 100) : 0;
}

export function computeQuickTypology(sentences: ConlluSentence[]) {
  let tokens = 0;
  let ov = 0;
  let vo = 0;
  let postp = 0;
  let prep = 0;
  let adjN = 0;
  let nAdj = 0;
  for (const s of sentences) {
    tokens += s.tokens.length;
    const byId = new Map(s.tokens.map((t) => [t.id, t]));
    for (const t of s.tokens) {
      const h = byId.get(t.head);
      if (!h) continue;
      if (t.baseDeprel === 'obj' && h.upos === 'VERB') {
        if (t.id < h.id) ov += 1;
        else vo += 1;
      } else if (t.baseDeprel === 'case' && t.upos === 'ADP') {
        if (t.id > h.id) postp += 1;
        else prep += 1;
      } else if (t.baseDeprel === 'amod' && t.upos === 'ADJ') {
        if (t.id < h.id) adjN += 1;
        else nAdj += 1;
      }
    }
  }
  return {
    sentences: sentences.length,
    tokens,
    ovPct: pct(ov, vo),
    ovTotal: ov + vo,
    postpPct: pct(postp, prep),
    postpTotal: postp + prep,
    adjNPct: pct(adjN, nAdj),
    adjNTotal: adjN + nAdj,
  };
}
