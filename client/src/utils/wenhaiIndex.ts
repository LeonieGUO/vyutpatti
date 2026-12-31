import { webdataUrl } from '../generated/projectStats';
import {
  formatLfw,
  formatPageDisplay,
  type WenhaiEntry,
  type WenhaiIndexMeta,
  type WenhaiMixedClass,
  type WenhaiPageItem,
  type WenhaiRhyme,
  type WenhaiStore,
} from './wenhaiLookup';

export {
  extractTangutChars,
  formatPageDisplay,
  lookupWenhaiByChar,
  lookupWenhaiByLfw,
  lookupWenhaiByRef,
  type WenhaiEntry,
  type WenhaiIndexMeta,
  type WenhaiMixedClass,
  type WenhaiPageItem,
  type WenhaiQueryResult,
  type WenhaiResolvedSelection,
  type WenhaiRhyme,
  type WenhaiStore,
} from './wenhaiLookup';

interface RawWenhaiPayload {
  meta: WenhaiIndexMeta;
  rhymes: WenhaiRhyme[];
  mixed: WenhaiMixedClass[];
  pages: string[];
  entries: Array<[string, number, string, string, string?, string?]>;
}

let cachedPromise: Promise<WenhaiStore> | null = null;
let cachedStore: WenhaiStore | null = null;

export function getWenhaiImageUrl(page: string, baseUrl = 'https://www.babelstone.co.uk/Tangut/Wenhai/'): string {
  const info = formatPageDisplay(page);
  return `${baseUrl}Wenhai_${info.vol}${info.folio}${info.letter}.jpg`;
}

export async function loadWenhaiStore(): Promise<WenhaiStore> {
  if (cachedStore) return cachedStore;
  if (!cachedPromise) {
    cachedPromise = fetch(webdataUrl('wenhai_index.json'))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RawWenhaiPayload>;
      })
      .then((raw) => {
        const byChar = new Map<string, WenhaiEntry>();
        const byLfw = new Map<number, WenhaiEntry>();
        const byRef = new Map<
          string,
          { entry: WenhaiEntry; ref: string; page: string; col: number; pos: number; sectionId: string }
        >();
        const byPage = new Map<string, WenhaiPageItem[]>();
        const bySection = new Map<string, WenhaiEntry[]>();
        const rhymeMap = new Map<string, WenhaiRhyme>();
        const mixedMap = new Map<string, WenhaiMixedClass>();
        const pageIndexMap = new Map<string, number>();

        raw.rhymes.forEach((r) => rhymeMap.set(r.id, r));
        raw.mixed.forEach((m) => mixedMap.set(m.id, m));
        raw.pages.forEach((p, idx) => pageIndexMap.set(p, idx));

        const entries: WenhaiEntry[] = raw.entries.map((row) => {
          const [ch, lfw, ref, sectionId, altRef, altSectionId] = row;
          const cp = ch.codePointAt(0) || 0;
          const ucode = cp.toString(16).toUpperCase();
          const page = ref.slice(0, 5);
          const vol = (ref[0] === 'M' ? 'M' : 'L') as 'L' | 'M';
          const folio = ref.slice(1, 3);
          const half = (ref[4] === '2' ? '2' : '1') as '1' | '2';
          const col = Number.parseInt(ref[5], 10);
          const pos = Number.parseInt(ref[6], 10);
          const entry: WenhaiEntry = {
            char: ch,
            ucode,
            lfw,
            lfwFormatted: formatLfw(lfw),
            ref,
            page,
            vol,
            folio,
            half,
            letter: half === '1' ? 'A' : 'B',
            col,
            pos,
            sectionId,
            altRef,
            altSectionId,
          };

          byChar.set(ch, entry);
          byLfw.set(lfw, entry);
          byRef.set(ref, { entry, ref, page, col, pos, sectionId });

          const pageArr = byPage.get(page) || [];
          pageArr.push({ entry, ref, col, pos, isAlt: false });
          byPage.set(page, pageArr);

          const secArr = bySection.get(sectionId) || [];
          secArr.push(entry);
          bySection.set(sectionId, secArr);

          if (altRef) {
            const altPage = altRef.slice(0, 5);
            const altCol = Number.parseInt(altRef[5], 10);
            const altPos = Number.parseInt(altRef[6], 10);
            const altSec = altSectionId || sectionId;
            byRef.set(altRef, { entry, ref: altRef, page: altPage, col: altCol, pos: altPos, sectionId: altSec });
            const altPageArr = byPage.get(altPage) || [];
            altPageArr.push({ entry, ref: altRef, col: altCol, pos: altPos, isAlt: true });
            byPage.set(altPage, altPageArr);
          }

          return entry;
        });

        byPage.forEach((arr) => {
          arr.sort((a, b) => a.col - b.col || a.pos - b.pos || a.entry.lfw - b.entry.lfw);
        });

        const store: WenhaiStore = {
          meta: raw.meta,
          rhymes: raw.rhymes,
          mixed: raw.mixed,
          pages: raw.pages,
          pageIndexMap,
          entries,
          byChar,
          byLfw,
          byRef,
          byPage,
          bySection,
          rhymeMap,
          mixedMap,
        };
        cachedStore = store;
        return store;
      })
      .catch((err) => {
        cachedPromise = null;
        throw err;
      });
  }
  return cachedPromise;
}
