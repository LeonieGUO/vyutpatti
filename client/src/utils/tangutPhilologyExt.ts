import { webdataUrl } from '../generated/projectStats';

export interface TangutPhilologyExtEntry {
  ch: string;
  gx: string;
  ghc: string;
  kyc: string;
  miyake: string;
  nishida: string;
  sof: string;
  poly: string;
  polyPinyin: string;
  lfw: string;
  kycId: string;
  sofId: string;
  nisId: string;
  hanLoc: string;
  tyGroup: string;
  newTy: string;
  oldTy: string;
  wh: string;
  whFq: string;
  whby: string;
  hb: string;
  hbFq: string;
  cp: string;
  ci: string;
  cm: string;
  v1: string;
  v2: string;
  cf: string;
  grade: string;
  tense: string;
  tone: string;
  rhymeCls: string;
  xiaoyun: string;
  ids: string;
  comp: string;
  cangjie: string;
  n4522: string;
  strokes: string;
  four: string;
  radUnicode: string;
  radXiaHan: string;
  radKyc: string;
  radHan: string;
  enMeaning: string;
  enKeyword: string;
  enPos: string;
  enPhonClass: string;
  tibSenses: Array<{ w: string; z: string }>;
  gong2025Note: string;
}

export interface TangutPhilologyExtStore {
  byChar: Map<string, TangutPhilologyExtEntry>;
  byId: Map<string, string>;
  byCangjie: Map<string, string[]>;
  byTongyin: Map<string, string[]>;
  byPolyPinyin: Map<string, string[]>;
  totalChars: number;
}

let cachedPromise: Promise<TangutPhilologyExtStore | null> | null = null;

async function fetchGzipJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = await res.arrayBuffer();
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const text = await new Response(stream).text();
    return JSON.parse(text);
  }
  const text = new TextDecoder('utf-8').decode(bytes);
  return JSON.parse(text);
}

export function loadTangutPhilologyExt(): Promise<TangutPhilologyExtStore | null> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    try {
      const raw = (await fetchGzipJson(webdataUrl('tangut_philology_ext.json.gz'))) as {
        c?: Record<string, string[][]>;
        xiazangTib?: Record<string, { sof?: string; s?: Array<{ w: string; z: string }> }>;
        gong2025?: { r21_aw?: { examples?: Record<string, string> } };
      };
      const byChar = new Map<string, TangutPhilologyExtEntry>();
      const byId = new Map<string, string>();
      const byCangjie = new Map<string, string[]>();
      const byTongyin = new Map<string, string[]>();
      const byPolyPinyin = new Map<string, string[]>();

      const cMap = raw?.c || {};
      const xiazangTib = raw?.xiazangTib || {};
      const gongExamples = raw?.gong2025?.r21_aw?.examples || {};
      for (const ch of Object.keys(cMap)) {
        const arr = cMap[ch];
        if (!Array.isArray(arr) || arr.length < 6) continue;
        const [recons, ids, rhymes, syl, glyph, rads, enMeta = []] = arr;
        const rec: TangutPhilologyExtEntry = {
          ch,
          gx: recons[0] || '',
          ghc: recons[1] || '',
          kyc: recons[2] || '',
          miyake: recons[3] || '',
          nishida: recons[4] || '',
          sof: recons[5] || '',
          poly: recons[6] || '',
          polyPinyin: recons[7] || '',
          lfw: ids[0] || '',
          kycId: ids[1] || '',
          sofId: ids[2] || '',
          nisId: ids[3] || '',
          hanLoc: ids[4] || '',
          tyGroup: rhymes[0] || '',
          newTy: rhymes[1] || '',
          oldTy: rhymes[2] || '',
          wh: rhymes[3] || '',
          whFq: rhymes[4] || '',
          whby: rhymes[5] || '',
          hb: rhymes[6] || '',
          hbFq: rhymes[7] || '',
          cp: syl[0] || '',
          ci: syl[1] || '',
          cm: syl[2] || '',
          v1: syl[3] || '',
          v2: syl[4] || '',
          cf: syl[5] || '',
          grade: syl[6] || '',
          tense: syl[7] || '',
          tone: syl[8] || '',
          rhymeCls: syl[9] || '',
          xiaoyun: syl[10] || '',
          ids: glyph[0] || '',
          comp: glyph[1] || '',
          cangjie: glyph[2] || '',
          n4522: glyph[3] || '',
          strokes: glyph[4] || '',
          four: glyph[5] || '',
          radUnicode: rads[0] || '',
          radXiaHan: rads[1] || '',
          radKyc: rads[2] || '',
          radHan: rads[3] || '',
          enMeaning: enMeta[0] || '',
          enKeyword: enMeta[1] || '',
          enPos: enMeta[2] || '',
          enPhonClass: enMeta[3] || '',
          tibSenses: Array.isArray(xiazangTib[ch]?.s) ? xiazangTib[ch].s! : [],
          gong2025Note: gongExamples[ch] || '',
        };
        byChar.set(ch, rec);
        for (const idVal of [rec.kycId, rec.sofId, rec.nisId]) {
          if (idVal) byId.set(idVal.toUpperCase(), ch);
        }
        if (rec.cangjie) {
          for (const part of rec.cangjie.toLowerCase().split('/')) {
            const p = part.trim();
            if (!p) continue;
            const list = byCangjie.get(p) || [];
            list.push(ch);
            byCangjie.set(p, list);
          }
        }
        if (rec.tyGroup) {
          const list = byTongyin.get(rec.tyGroup) || [];
          list.push(ch);
          byTongyin.set(rec.tyGroup, list);
        }
        if (rec.polyPinyin) {
          for (const part of rec.polyPinyin.split('/')) {
            const p = part.trim().toLowerCase();
            if (!p) continue;
            const list = byPolyPinyin.get(p) || [];
            list.push(ch);
            byPolyPinyin.set(p, list);
          }
        }
      }

      return { byChar, byId, byCangjie, byTongyin, byPolyPinyin, totalChars: byChar.size };
    } catch {
      return null;
    }
  })();
  return cachedPromise;
}
