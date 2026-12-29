import { webdataUrl } from '../generated/projectStats';
import { normalizeAsciiPhon, normalizeChineseQuery } from '../../../shared/tangutLexiconCore';

export { normalizeAsciiPhon, normalizeChineseQuery };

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
      const isStatic =
        (import.meta as unknown as { env?: { VITE_STATIC_MODE?: string } }).env
          ?.VITE_STATIC_MODE === '1';
      const [res, overlayRes] = await Promise.all([
        fetch(webdataUrl('tangut_buddhist_lexicon.json')),
        isStatic ? Promise.resolve(null) : fetch('/api/tangut-lexicon/buddhist-overlay').catch(() => null),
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
