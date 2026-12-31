import type { GlossCacheEntry } from './corpusTypes.js';

export const HIGH_AMBIGUITY_YUEJI_PARTICLES: Record<string, string> = {
  '𗗙': '=OBJ/=GEN',
  '𘂆': '=FOC/-2DU/=CONC',
  '𗫂': '=TOP',
  '𗧓': '1SG/-1SG',
  '𗳒': '=INS/=INS.CVB',
  '𗖵': '=INS/=INS.CVB',
  '𗫶': '-PROG/=CONC',
  '𗦇': '=NMLZ/-NEC',
  '𗭪': '-PRF/=NMLZ',
  '𗞞': 'DIR1-',
  '𘙌': 'DIR1-/-1DU',
  '𗋚': 'DIR1-/IMP',
  '𘙇': 'DIR1-',
  '𗈪': 'DIR1-/Q',
  '𗱢': 'DIR1-',
  '𗭊': 'DIR2-',
  '𘗐': 'DIR2-',
  '𗌽': 'DIR2-/DIR1-',
  '𘝦𘃡': '=ERG',
};

export const LEGACY_TO_YUEJI_TAG_MAP: Record<string, string> = {
  PFV: 'DIR1-',
  PERF: 'DIR1-',
  P1: 'DIR1-',
  'PFV:IN': 'DIR1-',
  'PFV:OUT': 'DIR1-',
  'PFV:UP': 'DIR1-',
  'PFV:DOWN': 'DIR1-',
  'PFV:TOWARD': 'DIR1-',
  'PFV:AWAY': 'DIR1-',
  'PFV:DIR': 'DIR1-',
  P2: 'DIR2-',
  IRR: 'DIR2-',
  ANTIERG: '=OBJ',
  OBL: '=OBJ',
  PAT: '=OBJ',
  DAT: '=OBJ',
  ACC: '=OBJ',
  AGT: '=ERG',
  INST: '=INS',
  INSTR: '=INS',
  ASSC: '=COM',
  NOM: '=NMLZ',
  NMZ: '=NMLZ',
  NMLS: '=NMLZ',
  'NMLS:A': '=NMLZ',
  'NMLS:LOC': '=NMLZ',
  'NMLZ:AGT': '=NMLZ',
  'NMLZ:LOC': '=NMLZ',
  CAU: '-CAUS',
  VAL: '-APPL',
  'VAL.INC': '-APPL',
  SEQ: '=COND',
  FNL: '=SFP',
  FIN: '=SFP',
  INES: '=INE',
  INTESS: '=INE',
  ALL: '=LOC',
  TERM: '=LOC',
};

export const V4_CLAUSE_BREAK_RE = /[，。；：！？、,.!?;:「」『』《》—–…()\[\]（）]+$/;
export const V4_TANGUT_CHAR_RE = /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}\u{16FE0}]/gu;

export function normalizeGlcTokenToYueJi(glc: string, gla: string): string {
  let t = (glc || '').trim();
  if (t.startsWith('[') && t.endsWith(']') && t.indexOf('[', 1) === -1) {
    t = t.slice(1, -1).trim();
  }
  t = t.replace(/\[[AB]\]?/g, '').trim();
  if (t === '△' && gla === '𗫶') return '-PROG';
  if (/[^-=~][-=~][^-=~]/.test(t)) return t;
  const bare = t.replace(/^[-=~]+|[-=~]+$/g, '').toUpperCase();
  if (bare === 'QUOT') return 'QUOT';
  if (bare === 'COP') return 'COP';
  if (bare === 'COND' && gla === '𗓱') return 'COND';
  if (LEGACY_TO_YUEJI_TAG_MAP[bare]) return LEGACY_TO_YUEJI_TAG_MAP[bare];
  if (bare === 'NEG' && ['𗅋', '𘖑', '𗷝', '𗏺', '𗤋'].includes(gla)) return 'NEG-';
  if (bare === 'PROH' && gla === '𘅇') return 'PROH-';
  if (bare === 'POT' && gla === '𗉘') return 'POT-';
  if (bare === 'TOP' && ['𗫂', '𗹭'].includes(gla)) return '=TOP';
  if (bare === 'FOC' && gla === '𘂆') return '=FOC';
  if (bare === 'COND' && ['𗌭', '𘅍'].includes(gla)) return '=COND';
  if (bare === 'CONC' && gla === '𘓁') return '=CONC';
  if (bare === 'SFP' && gla === '𘃞') return '=SFP';
  if (bare === 'SFP:Q' && ['𗗂', '𘄢'].includes(gla)) return '=SFP:Q';
  if (bare === 'LOC' && ['𘕿', '𘋩'].includes(gla)) return '=LOC';
  if (bare === 'INE' && ['𗅁', '𘂤', '𘂧', '𘇂'].includes(gla)) return '=INE';
  if (bare === 'SUPE' && gla === '𗀔') return '=SUPE';
  if (bare === 'SUBE' && gla === '𗯴') return '=SUBE';
  if (bare === 'INS' && ['𗳒', '𗖵'].includes(gla)) return '=INS';
  if (bare === 'COM' && gla === '𗑠') return '=COM';
  if (bare === 'CMPR' && gla === '𗸒') return '=CMPR';
  if (bare === 'NMLZ' && ['𗇋', '𗦇', '𘏚', '𗡶', '𗰱'].includes(gla)) return '=NMLZ';
  if (bare === 'CAUS' && ['𗟻', '𗠔'].includes(gla)) return '-CAUS';
  if (bare === 'APPL' && ['𘃡', '𗣬'].includes(gla)) return '-APPL';
  if (bare === 'FUT' && gla === '𗗟') return '-FUT';
  if (bare === 'PRF' && gla === '𗭪') return '-PRF';
  if (bare === 'PROG' && gla === '𗫶') return '-PROG';
  if (bare === 'PL' && gla === '𗱕') return 'PL=';
  if (bare === 'PL' && ['𘆄', '𘜔'].includes(gla)) return '=PL';
  if (bare === 'INDF' && gla === '𗖌') return '=INDF';
  if (bare === 'OBJ' && gla === '𗗙') return '=OBJ';
  if (bare === 'GEN' && gla === '𗗙') return '=GEN';
  if (bare === 'ERG' && gla === '𘝦𘃡') return '=ERG';
  return t;
}

export function buildYueJiNormalizedMarkdown(entry: GlossCacheEntry): {
  markdown: string;
  changed: boolean;
} {
  const sents = entry.sentences || [];
  if (!sents.length) return { markdown: entry.markdown || '', changed: false };
  let changed = false;
  const blocks: string[] = [];
  for (const s of sents) {
    const toks = s.tokens || [];
    if (!toks.length) continue;
    const rawItems: Array<[string, string, string]> = [];
    for (const tok of toks) {
      const a = String(tok.gla || '').trim();
      const b = String(tok.glb || '').trim();
      const c = String(tok.glc || '').trim();
      const nc = normalizeGlcTokenToYueJi(c, a);
      let nb = b;
      if (/^[-=~]/.test(nc) && !/[^-=~][-=~][^-=~]/.test(nc) && nb) {
        nb = `${nc[0]}${nb.replace(/^[-=~]+/, '')}`;
      } else if (/[-=]$/.test(nc) && nc.length > 1 && !/[^-=~][-=~][^-=~]/.test(nc) && nb) {
        nb = `${nb.replace(/[-=~]+$/, '')}${nc[nc.length - 1]}`;
      } else if (!/^[-=~]/.test(nc) && !/[-=~]$/.test(nc) && nb) {
        nb = nb.replace(/^[-=~]+|[-=~]+$/g, '');
      }
      if (nc !== c || nb !== b) changed = true;
      rawItems.push([a, nb || b, nc || c]);
    }
    const redupItems: Array<[string, string, string]> = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      if (i + 1 < rawItems.length) {
        const [a1, b1, c1] = rawItems[i];
        const [a2, b2, c2] = rawItems[i + 1];
        const t1 = a1.match(V4_TANGUT_CHAR_RE) || [];
        const t2 = a2.match(V4_TANGUT_CHAR_RE) || [];
        if (
          !V4_CLAUSE_BREAK_RE.test(a1) &&
          t1.length === 1 &&
          t2.length === 1 &&
          !/^[-=~]|[-=~]$/.test(c1) &&
          (t2[0] === '\u{16FE0}' || (t1[0] === t2[0] && !/^[-=~]|[-=~]$/.test(c2)))
        ) {
          const s1 = b1.replace(/^[-=~]+|[-=~]+$/g, '');
          const s2 = t2[0] === '\u{16FE0}' ? s1 : b2.replace(/^[-=~]+|[-=~]+$/g, '');
          const newC = t2[0] === '\u{16FE0}' || c1 === c2 ? `${c1}~RED` : `${c1}~${c2}`;
          redupItems.push([a1 + a2, `${s1}~${s2}`, newC]);
          changed = true;
          i += 1;
          continue;
        }
      }
      redupItems.push(rawItems[i]);
    }
    const prefItems: Array<[string, string, string]> = [];
    for (let i = 0; i < redupItems.length; i += 1) {
      const [a, b, c] = redupItems[i];
      if (
        c.length > 1 &&
        /[-=]$/.test(c) &&
        !/^[-=]/.test(c) &&
        !V4_CLAUSE_BREAK_RE.test(a) &&
        i + 1 < redupItems.length &&
        !/^[-=]/.test(redupItems[i + 1][2])
      ) {
        const sep = c[c.length - 1];
        const [ha, hb, hc] = redupItems[i + 1];
        prefItems.push([
          a + ha,
          b.replace(/[-=]+$/, '') + sep + hb.replace(/^[-=]+/, ''),
          c.replace(/[-=]+$/, '') + sep + hc,
        ]);
        changed = true;
        i += 1;
        continue;
      }
      prefItems.push([a, b, c]);
    }
    const finalItems: Array<[string, string, string]> = [];
    for (const [a, b, c] of prefItems) {
      if (c.length > 1 && /^[-=~]/.test(c) && !/[-=]$/.test(c)) {
        const sep = c[0];
        if (finalItems.length > 0 && !V4_CLAUSE_BREAK_RE.test(finalItems[finalItems.length - 1][0])) {
          const prev = finalItems[finalItems.length - 1];
          prev[0] = prev[0] + a;
          prev[1] = prev[1].replace(/[-=~]+$/, '') + sep + b.replace(/^[-=~]+/, '');
          prev[2] = prev[2] + sep + c.replace(/^[-=~]+/, '');
          changed = true;
          continue;
        } else if (sep === '=') {
          finalItems.push([a, b.replace(/^=+/, ''), c.replace(/^=+/, '')]);
          changed = true;
          continue;
        }
      }
      finalItems.push([a, b, c]);
    }
    const gla = finalItems.map((x) => x[0]);
    const glb = finalItems.map((x) => x[1]);
    const glc = finalItems.map((x) => x[2]);
    const lines = ['```gloss'];
    if (s.num) lines.push(`\\num ${s.num}`);
    lines.push(`\\ex ${s.ex || gla.join('')}`);
    lines.push(`\\gla ${gla.join(' ')}`);
    lines.push(`\\glb ${glb.join(' ')}`);
    lines.push(`\\glc ${glc.join(' ')}`);
    lines.push(`\\ft ${s.ft || ''}`);
    lines.push('```');
    blocks.push(lines.join('\n'));
  }
  const md = blocks.join('\n\n');
  return { markdown: md || entry.markdown || '', changed };
}
