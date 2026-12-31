import { normalizeAsciiPhon, normalizeChineseQuery } from './tangutBuddhistLexicon';
import { webdataUrl } from '../generated/projectStats';
import type {
  TangutVerbDictPayload,
  TangutVerbEntry,
  TangutVerbStore,
  VerbPrivateOverlayEntry,
  VerbPrivateOverlayFile,
  VerbVerificationStatus,
} from './tangutVerbMeta';

export {
  VERB_CLASS_META,
  VERB_DIR_FLEX_META,
  VERB_FRAME_META,
  VERB_TPL_SLOT_META,
  VERB_TR_META,
  VERB_VOL_META,
  type TangutVerbDerivPair,
  type TangutVerbDictPayload,
  type TangutVerbEntry,
  type TangutVerbExample,
  type TangutVerbStore,
  type VerbCaseFrame,
  type VerbDirFlex,
  type VerbFreqBreakdown,
  type VerbMorphClass,
  type VerbPrivateExample,
  type VerbPrivateOverlayEntry,
  type VerbPrivateOverlayFile,
  type VerbProvenanceItem,
  type VerbQuadrant,
  type VerbTemplateSlot,
  type VerbTransitivity,
  type VerbVerificationStatus,
  type VerbVolitionality,
} from './tangutVerbMeta';

let cachedPromise: Promise<TangutVerbStore | null> | null = null;
let cachedRawPayload: TangutVerbDictPayload | null = null;

function buildVerbStoreFromPayload(
  payload: TangutVerbDictPayload,
  privateOverlay: VerbPrivateOverlayFile | null,
  privateOverlayReason?: string,
): TangutVerbStore {
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  const byStem = new Map<string, TangutVerbEntry>();
  const searchIndex = entries.map((entry) => {
    byStem.set(entry.a, entry);
    if (entry.b) byStem.set(entry.b, entry);
    const ov = privateOverlay?.entries?.[entry.a];
    const extraLocal = ov
      ? [
          ...ov.provenance.map((p) => `${p.label} ${p.ref || ''} ${p.shelfmark || ''}`),
          ov.manualNote || '',
          ov.manualRef || '',
        ].join(' ')
      : '';
    const rawText = [
      entry.a,
      entry.b || '',
      entry.zh,
      entry.en,
      entry.tib || '',
      entry.frame,
      entry.frameDetail,
      entry.trigger || '',
      entry.note || '',
      entry.dirNote || '',
      entry.deriv?.rel || '',
      entry.ex?.source || '',
      extraLocal,
    ].join(' ');
    const zhNorm = normalizeChineseQuery(rawText);
    const phonNorm = normalizeAsciiPhon(
      `${entry.gxA} ${entry.ghcA} ${entry.gxB || ''} ${entry.ghcB || ''} ${entry.en} ${entry.tib || ''} ${entry.frame}`,
    );
    return { entry, zhNorm, phonNorm };
  });
  const { entries: _omit, ...meta } = payload;
  void _omit;
  return { meta, entries, byStem, searchIndex, privateOverlay, privateOverlayReason };
}

export function buildVerbStoreWithOverlay(
  currentStore: TangutVerbStore,
  privateOverlay: VerbPrivateOverlayFile | null,
  privateOverlayReason?: string,
): TangutVerbStore {
  if (cachedRawPayload) {
    const next = buildVerbStoreFromPayload(cachedRawPayload, privateOverlay, privateOverlayReason);
    cachedPromise = Promise.resolve(next);
    return next;
  }
  const next: TangutVerbStore = {
    ...currentStore,
    privateOverlay,
    privateOverlayReason,
  };
  cachedPromise = Promise.resolve(next);
  return next;
}

export async function rebuildVerbPrivateOverlayApi(): Promise<VerbPrivateOverlayFile> {
  const res = await fetch('/api/tangut-lexicon/verb-overlay/rebuild', {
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
  const data = (await res.json()) as { overlay: VerbPrivateOverlayFile };
  return data.overlay;
}

export async function updateVerbOverlayEntryApi(payload: {
  stemA: string;
  status?: VerbVerificationStatus;
  resetManualStatus?: boolean;
  manualNote?: string;
  manualRef?: string;
}): Promise<{
  entry: VerbPrivateOverlayEntry;
  overlayMeta: Omit<VerbPrivateOverlayFile, 'entries'>;
}> {
  const res = await fetch('/api/tangut-lexicon/verb-overlay/entry', {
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
    entry: VerbPrivateOverlayEntry;
    overlayMeta: Omit<VerbPrivateOverlayFile, 'entries'>;
  };
}

export function loadTangutVerbDict(): Promise<TangutVerbStore | null> {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    try {
      const isStatic =
        (import.meta as unknown as { env?: { VITE_STATIC_MODE?: string } }).env
          ?.VITE_STATIC_MODE === '1';
      const [res, overlayRes] = await Promise.all([
        fetch(webdataUrl('tangut_verb_dictionary.json')),
        isStatic ? Promise.resolve(null) : fetch('/api/tangut-lexicon/verb-overlay').catch(() => null),
      ]);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload = (await res.json()) as TangutVerbDictPayload;
      cachedRawPayload = payload;
      let privateOverlay: VerbPrivateOverlayFile | null = null;
      let privateOverlayReason: string | undefined;
      if (overlayRes && overlayRes.ok) {
        try {
          const ovJson = (await overlayRes.json()) as {
            available?: boolean;
            reason?: string;
            overlay?: VerbPrivateOverlayFile;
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
      return buildVerbStoreFromPayload(payload, privateOverlay, privateOverlayReason);
    } catch {
      cachedPromise = null;
      return null;
    }
  })();
  return cachedPromise;
}

export function searchTangutVerbs(
  store: TangutVerbStore | null,
  query: string,
  limit = 6,
): TangutVerbEntry[] {
  if (!store) return [];
  const q = query.trim();
  if (!q) return [];
  const qZh = normalizeChineseQuery(q);
  const qPhon = normalizeAsciiPhon(q);
  const isTangut = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/u.test(q);

  const scored: Array<{ entry: TangutVerbEntry; score: number }> = [];
  for (const item of store.searchIndex) {
    const e = item.entry;
    let score = 0;
    if (e.a === q || e.b === q) {
      score = 2000;
    } else if (isTangut) {
      if (e.deriv && e.deriv.ch === q) score = 1500;
      else if (q.includes(e.a) || (e.b && q.includes(e.b))) score = 1200;
    } else {
      const zhHead = normalizeChineseQuery(e.zh);
      if (qZh && zhHead === qZh) score = 950;
      else if (qZh && zhHead.includes(qZh)) score = 600;
      else if (qPhon.length >= 2 && item.phonNorm.includes(qPhon)) score = 420;
      else if (qZh && item.zhNorm.includes(qZh)) score = 260;
    }
    if (score > 0) {
      if (e.curated) score += 80;
      if (e.b) score += 30;
      score += Math.min(e.freq, 50);
      scored.push({ entry: e, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}
