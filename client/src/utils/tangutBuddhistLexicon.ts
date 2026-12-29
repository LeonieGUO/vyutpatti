import { webdataUrl } from '../generated/projectStats';

export type BuddhistCategory =
  | 'tantra'
  | 'madhyamaka'
  | 'pramana'
  | 'yogacara'
  | 'vinaya'
  | 'meditation'
  | 'terms'
  | 'texts'
  | 'common';

export type BuddhistStyle = 'bilingual-pair' | 'tibetan-calque' | 'sinitic-loan' | 'general';

export type BuddhistVerificationStatus = 'verified' | 'scholarly' | 'draft';

export interface BuddhistProvenanceItem {
  kind: 'document' | 'parallel_edition' | 'ancient_book' | 'gloss_corpus' | 'glossary_md' | 'manual';
  label: string;
  ref?: string;
  shelfmark?: string;
  docId?: string;
  paragraphId?: string;
  paragraphIndex?: number;
  status?: 'verified' | 'imported' | 'draft';
  localOnly: true;
}

export interface BuddhistFreqBreakdown {
  totalLocalHits: number;
  verifiedGlossHits: number;
  importedGlossHits: number;
  draftGlossHits: number;
  documentHits: number;
  parallelHits: number;
  ancientBookHits: number;
  glossaryMdHits: number;
  topSources: Array<{ label: string; count: number }>;
}

export interface BuddhistPrivateExample {
  tangut: string;
  chinese: string;
  tibetan?: string;
  source: string;
  ref?: string;
  status: 'verified' | 'imported' | 'draft';
  docId?: string;
  paragraphId?: string;
  localOnly: true;
}

export interface BuddhistPrivateOverlayEntry {
  status: BuddhistVerificationStatus;
  statusSource: 'manual' | 'auto';
  provenance: BuddhistProvenanceItem[];
  freqBreakdown: BuddhistFreqBreakdown;
  privateExamples: BuddhistPrivateExample[];
  manualNote?: string;
  manualRef?: string;
  updatedAt?: string;
}

export interface BuddhistPrivateOverlayFile {
  version: number;
  builtAt: string;
  totalHeadwords: number;
  countsByStatus: { verified: number; scholarly: number; draft: number };
  withProvenance: number;
  withPrivateExamples: number;
  withAnyExample: number;
  freqBasisZh: string;
  freqBasisEn: string;
  entries: Record<string, BuddhistPrivateOverlayEntry>;
}

export interface TangutBuddhistExample {
  tangut: string;
  chinese: string;
  source?: string;
}

export interface TangutBuddhistEntry {
  t: string; // Tangut compound
  gx: string; // GX202411 reading
  ghc: string; // GHC reading
  zh: string; // Chinese Buddhist equivalent
  lit?: string; // Literal morpheme sense
  tib?: string; // Tibetan Wylie
  skt?: string; // Sanskrit IAST
  en?: string; // English gloss
  cat: BuddhistCategory;
  st: BuddhistStyle;
  status?: BuddhistVerificationStatus;
  src?: string[];
  freq: number;
  pair?: string[]; // Paired Han/Tibetan variant Tangut forms
  note?: string;
  ex?: TangutBuddhistExample;
}

export interface TangutBuddhistLexiconPayload {
  version: string;
  title: string;
  titleEn: string;
  totalEntries: number;
  withTibetan: number;
  withSanskrit: number;
  withExample?: number;
  statusCounts?: { verified: number; scholarly: number; draft: number };
  freqBasis?: { zh: string; en: string };
  auditMethodology?: { zh: string; en: string };
  categories: Record<string, number>;
  styles: Record<string, number>;
  entries: TangutBuddhistEntry[];
}

export interface TangutBuddhistStore {
  meta: Omit<TangutBuddhistLexiconPayload, 'entries'>;
  entries: TangutBuddhistEntry[];
  byTangut: Map<string, TangutBuddhistEntry>;
  searchIndex: Array<{ entry: TangutBuddhistEntry; norm: string; phonNorm: string; zhNorm: string }>;
  privateOverlay?: BuddhistPrivateOverlayFile | null;
  privateOverlayReason?: string;
}

export const BUDDHIST_CATEGORY_META: Record<
  BuddhistCategory,
  { zh: string; en: string; color: string; bg: string }
> = {
  tantra: { zh: '密教', en: 'Tantra', color: '#f472b6', bg: 'rgba(244, 114, 182, 0.13)' },
  madhyamaka: { zh: '中觀', en: 'Madhyamaka', color: '#34d399', bg: 'rgba(52, 211, 153, 0.13)' },
  pramana: { zh: '因明量論', en: 'Pramāṇa', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.13)' },
  yogacara: { zh: '唯識法相', en: 'Yogācāra & Abhidharma', color: '#a78bfa', bg: 'rgba(167, 139, 250, 0.13)' },
  vinaya: { zh: '戒律', en: 'Vinaya', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.13)' },
  meditation: { zh: '禪定', en: 'Meditation', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.13)' },
  terms: { zh: '基本名相', en: 'Basic Terms', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.13)' },
  texts: { zh: '經論', en: 'Scriptures', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.13)' },
  common: { zh: '佛典常用詞', en: 'General Usage', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.13)' },
};

export const BUDDHIST_STYLE_META: Record<
  BuddhistStyle,
  { zh: string; en: string; color: string; bg: string }
> = {
  'bilingual-pair': { zh: '漢藏雙譯對照', en: 'Sino-Tibetan Pair', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' },
  'tibetan-calque': { zh: '藏式意譯詞', en: 'Tibetan Calque', color: '#34d399', bg: 'rgba(52, 211, 153, 0.14)' },
  'sinitic-loan': { zh: '漢式音譯·直譯', en: 'Sinitic-Based', color: '#7dd3fc', bg: 'rgba(56, 189, 248, 0.14)' },
  general: { zh: '佛教複合詞', en: 'Buddhist Compound', color: '#c4b5fd', bg: 'rgba(167, 139, 250, 0.13)' },
};

// Lightweight S/T Chinese normalization so users can search in either Traditional or Simplified Chinese
const SIMP_TO_TRAD: Record<string, string> = {
  萨: '薩', 来: '來', 觉: '覺', 刚: '剛', 须: '須', 弥: '彌', 罗: '羅', 刹: '剎', 药: '藥',
  紧: '緊', 楼: '樓', 叶: '葉', 护: '護', 夺: '奪', 坏: '壞', 满: '滿', 蕴: '蘊', 胜: '勝',
  论: '論', 属: '屬', 义: '義', 圆: '圓', 净: '淨', 灭: '滅', 恼: '惱', 烦: '煩', 众: '眾',
  门: '門', 经: '經', 语: '語', 顶: '頂', 礼: '禮', 养: '養', 脱: '脫', 严: '嚴', 无: '無',
  圣: '聖', 观: '觀', 师: '師', 国: '國', 实: '實', 诸: '諸', 虚: '虛', 续: '續', 诀: '訣',
  导: '導', 识: '識', 汉: '漢', 译: '譯', 词: '詞', 汇: '彙', 狱: '獄', 饿: '餓',
  轮: '輪', 业: '業', 禅: '禪', 华: '華', 莲: '蓮', 宝: '寶', 仪: '儀',
  轨: '軌', 坛: '壇', 释: '釋', 卢: '盧', 贤: '賢', 闻: '聞',
  独: '獨', 缘: '緣', 谛: '諦', 执: '執', 颠: '顛', 戏: '戲', 忏: '懺', 随: '隨', 资: '資',
  粮: '糧', 显: '顯', 边: '邊', 尽: '盡', 进: '進', 转: '轉', 归: '歸',
  现: '現', 证: '證', 应: '應', 体: '體', 阴: '陰', 迁: '遷', 气: '氣', 脉: '脈', 点: '點',
  开: '開', 变: '變', 灵: '靈', 验: '驗', 悯: '憫', 赞: '讚', 叹: '歎', 颂: '頌',
  称: '稱', 说: '說', 听: '聽', 读: '讀', 诵: '誦', 书: '書', 写: '寫', 愿: '願', 请: '請',
  济: '濟', 团: '團', 蓝: '藍', 庙: '廟', 斋: '齋', 锡: '錫', 璎: '瓔', 盖: '蓋',
  狮: '獅', 鸟: '鳥', 龙: '龍', 鹏: '鵬', 碍: '礙', 难: '難', 钵: '缽', 筹: '籌',
  头: '頭', 脑: '腦', 颅: '顱', 铃: '鈴', 达: '達', 阁: '閣', 广: '廣',
  总: '總', 诃: '訶', 呐: '吶', 啰: '囉', 哒: '噠',
};

export function normalizeChineseQuery(s: string): string {
  let out = '';
  for (const ch of s) {
    out += SIMP_TO_TRAD[ch] || ch;
  }
  return out.toLowerCase().trim();
}

export function normalizeAsciiPhon(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¹²⁰'’`·ˑ\-_.,;:()\[\]{}]/g, '')
    .replace(/ŋ/g, 'ng')
    .replace(/ś/g, 's')
    .replace(/ź/g, 'z')
    .replace(/ɣ/g, 'g')
    .replace(/ɨ/g, 'i')
    .replace(/ə/g, 'e')
    .replace(/ɛ/g, 'e')
    .replace(/ɔ/g, 'o')
    .toLowerCase()
    .trim();
}

let cachedPromise: Promise<TangutBuddhistStore | null> | null = null;

function buildStoreFromPayload(
  payload: TangutBuddhistLexiconPayload,
  privateOverlay: BuddhistPrivateOverlayFile | null,
  privateOverlayReason?: string,
): TangutBuddhistStore {
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  const byTangut = new Map<string, TangutBuddhistEntry>();
  const searchIndex = entries.map((entry) => {
    byTangut.set(entry.t, entry);
    const ov = privateOverlay?.entries?.[entry.t];
    const privateProvText = ov
      ? [
          ov.manualNote || '',
          ov.manualRef || '',
          ...ov.provenance.map((p) => `${p.label} ${p.ref || ''} ${p.shelfmark || ''}`),
        ].join(' ')
      : '';
    const rawAll = [
      entry.t,
      entry.zh,
      entry.lit || '',
      entry.tib || '',
      entry.skt || '',
      entry.en || '',
      entry.note || '',
      ...(entry.src || []),
      privateProvText,
    ].join(' ');
    const zhNorm = normalizeChineseQuery(rawAll);
    const phonNorm = normalizeAsciiPhon(
      `${entry.gx} ${entry.ghc} ${entry.tib || ''} ${entry.skt || ''} ${entry.en || ''} ${privateProvText}`,
    );
    return { entry, norm: `${zhNorm} ${phonNorm}`, phonNorm, zhNorm };
  });
  const { entries: _omit, ...meta } = payload;
  return { meta, entries, byTangut, searchIndex, privateOverlay, privateOverlayReason };
}

let cachedRawPayload: TangutBuddhistLexiconPayload | null = null;

export function applyPrivateOverlayToStore(
  store: TangutBuddhistStore,
  overlay: BuddhistPrivateOverlayFile | null,
  reason?: string,
): TangutBuddhistStore {
  const payload: TangutBuddhistLexiconPayload = cachedRawPayload || {
    ...store.meta,
    entries: store.entries,
  };
  const next = buildStoreFromPayload(payload, overlay, reason);
  cachedPromise = Promise.resolve(next);
  return next;
}

export async function rebuildBuddhistPrivateOverlayApi(): Promise<BuddhistPrivateOverlayFile> {
  const res = await fetch('/api/tangut-lexicon/buddhist-overlay/rebuild', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err?.error) msg = err.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const data = (await res.json()) as { overlay: BuddhistPrivateOverlayFile };
  return data.overlay;
}

export async function updateBuddhistOverlayEntryApi(payload: {
  headword: string;
  status?: BuddhistVerificationStatus;
  resetManualStatus?: boolean;
  manualNote?: string;
  manualRef?: string;
}): Promise<{
  entry: BuddhistPrivateOverlayEntry;
  overlayMeta: Omit<BuddhistPrivateOverlayFile, 'entries'>;
}> {
  const res = await fetch('/api/tangut-lexicon/buddhist-overlay/entry', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const err = (await res.json()) as { error?: string };
      if (err?.error) msg = err.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return (await res.json()) as {
    entry: BuddhistPrivateOverlayEntry;
    overlayMeta: Omit<BuddhistPrivateOverlayFile, 'entries'>;
  };
}

export function loadTangutBuddhistLexicon(): Promise<TangutBuddhistStore | null> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    try {
      const [res, overlayRes] = await Promise.all([
        fetch(webdataUrl('tangut_buddhist_lexicon.json')),
        fetch('/api/tangut-lexicon/buddhist-overlay').catch(() => null),
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as TangutBuddhistLexiconPayload;
      cachedRawPayload = payload;
      let privateOverlay: BuddhistPrivateOverlayFile | null = null;
      let privateOverlayReason: string | undefined;
      if (overlayRes && overlayRes.ok) {
        try {
          const ovJson = (await overlayRes.json()) as {
            available?: boolean;
            reason?: string;
            overlay?: BuddhistPrivateOverlayFile;
          };
          if (ovJson.available && ovJson.overlay) {
            privateOverlay = ovJson.overlay;
          } else {
            privateOverlayReason = ovJson.reason;
          }
        } catch {
          // ignore
        }
      }
      return buildStoreFromPayload(payload, privateOverlay, privateOverlayReason);
    } catch {
      cachedPromise = null;
      return null;
    }
  })();
  return cachedPromise;
}

export function searchBuddhistLexicon(
  store: TangutBuddhistStore | null,
  query: string,
  limit = 20,
): TangutBuddhistEntry[] {
  if (!store) return [];
  const q = query.trim();
  if (!q) return [];
  const qZh = normalizeChineseQuery(q);
  const qPhon = normalizeAsciiPhon(q);
  const isTangut = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(q);

  const scored: Array<{ entry: TangutBuddhistEntry; score: number }> = [];
  for (const item of store.searchIndex) {
    const e = item.entry;
    let score = 0;
    if (e.t === q) {
      score = 1000;
    } else if (isTangut) {
      if (e.t.includes(q)) {
        score = 600 + (e.t.startsWith(q) ? 80 : 0) - Array.from(e.t).length * 4;
      } else if (q.includes(e.t)) {
        score = 480 + Array.from(e.t).length * 20;
      }
    } else {
      const zhField = normalizeChineseQuery(`${e.zh} ${e.lit || ''}`);
      if (qZh && zhField === qZh) {
        score = 900;
      } else if (qZh && zhField.includes(qZh)) {
        score = 520 + (zhField.startsWith(qZh) ? 60 : 0);
      } else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) {
        score = 380;
      } else if (qZh && item.zhNorm.includes(qZh)) {
        score = 220;
      }
    }
    if (score > 0) {
      if (e.st === 'bilingual-pair') score += 25;
      score += Math.min(e.freq, 40);
      scored.push({ entry: e, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}
