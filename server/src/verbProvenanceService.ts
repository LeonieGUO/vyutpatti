import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDataDir } from './storage.js';
import {
  addPrivateExample,
  addProvenanceItem,
  bumpProvenanceSource,
  cleanSnippet,
  createBaseProvenanceAcc,
  extractShelfmark,
  finalizeBaseAccumulator,
  formatDocLabel,
  recordGlossCacheHit,
  scanAncientBooksForProvenance,
  scanGlossCacheForProvenance,
  scanGlossaryMarkdownsForProvenance,
  type BaseProvenanceAcc,
} from './provenanceIndexCore.js';
import type {
  VerbFreqBreakdown,
  VerbPrivateExample,
  VerbPrivateOverlayEntry,
  VerbPrivateOverlayFile,
  VerbProvenanceItem,
  VerbVerificationStatus,
} from '../../shared/dist/contracts/tangutLexiconContracts.js';

export type {
  VerbFreqBreakdown,
  VerbPrivateExample,
  VerbPrivateOverlayEntry,
  VerbPrivateOverlayFile,
  VerbProvenanceItem,
  VerbVerificationStatus,
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OVERLAY_FILENAME = 'verb_dictionary_private_provenance.json';
const TANGUT_CHAR_RE = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]/gu;

interface CachedOverlay {
  filePath: string;
  mtimeMs: number;
  data: VerbPrivateOverlayFile;
}

let cachedOverlay: CachedOverlay | null = null;

export function getVerbOverlayPath(dataDirOverride?: string): string {
  return path.join(dataDirOverride || getDataDir(), OVERLAY_FILENAME);
}

function resolvePublicVerbDictPath(overridePath?: string): string | null {
  if (overridePath && fs.existsSync(overridePath)) return overridePath;
  const candidates = [
    path.resolve(__dirname, '../../docs/webdata/tangut_verb_dictionary.json'),
    path.resolve(__dirname, '../../client/dist/webdata/tangut_verb_dictionary.json'),
    path.resolve(process.cwd(), 'docs/webdata/tangut_verb_dictionary.json'),
    path.resolve(process.cwd(), 'client/dist/webdata/tangut_verb_dictionary.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

interface VerbMetaInfo {
  a: string;
  b?: string;
  curated: boolean;
  hasPublicExample: boolean;
  hasScholarlyMeta: boolean;
}

interface StemLookup {
  stemA: string;
  role: 'A' | 'B';
}

interface Accumulator extends BaseProvenanceAcc {
  stemAHits: number;
  stemBHits: number;
}

function createAcc(): Accumulator {
  return {
    ...createBaseProvenanceAcc(),
    stemAHits: 0,
    stemBHits: 0,
  };
}

const addProvenance = (acc: Accumulator, item: VerbProvenanceItem) =>
  addProvenanceItem(acc, item, 24);
const addExample = (acc: Accumulator, ex: VerbPrivateExample) =>
  addPrivateExample(acc, ex, 12);
const bumpSource = bumpProvenanceSource;

function findVerbsInText(
  text: string,
  stemIndex: Map<string, StemLookup[]>,
): Map<string, { total: number; stemA: number; stemB: number }> {
  const counts = new Map<string, { total: number; stemA: number; stemB: number }>();
  if (!text) return counts;
  TANGUT_CHAR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TANGUT_CHAR_RE.exec(text)) !== null) {
    const hits = stemIndex.get(match[0]);
    if (!hits) continue;
    for (const h of hits) {
      let c = counts.get(h.stemA);
      if (!c) {
        c = { total: 0, stemA: 0, stemB: 0 };
        counts.set(h.stemA, c);
      }
      c.total++;
      if (h.role === 'A') c.stemA++;
      else c.stemB++;
    }
  }
  return counts;
}

export function loadVerbPrivateOverlay(dataDirOverride?: string): VerbPrivateOverlayFile | null {
  const filePath = getVerbOverlayPath(dataDirOverride);
  if (!fs.existsSync(filePath)) return null;
  try {
    const st = fs.statSync(filePath);
    if (cachedOverlay && cachedOverlay.filePath === filePath && cachedOverlay.mtimeMs === st.mtimeMs) {
      return cachedOverlay.data;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as VerbPrivateOverlayFile;
    if (!parsed || typeof parsed !== 'object' || !parsed.entries) return null;
    cachedOverlay = { filePath, mtimeMs: st.mtimeMs, data: parsed };
    return parsed;
  } catch {
    return null;
  }
}

function writeOverlayAtomically(filePath: string, data: VerbPrivateOverlayFile): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf-8');
  fs.renameSync(tmpPath, filePath);
  try {
    const st = fs.statSync(filePath);
    cachedOverlay = { filePath, mtimeMs: st.mtimeMs, data };
  } catch {
    cachedOverlay = null;
  }
}

function recomputeSummaryMeta(
  overlay: VerbPrivateOverlayFile,
  publicExampleStems: Set<string>,
): void {
  const counts = { verified: 0, scholarly: 0, draft: 0 };
  let withProvenance = 0;
  let withPrivateExamples = 0;
  let withAnyExample = 0;

  for (const [stemA, rec] of Object.entries(overlay.entries)) {
    counts[rec.status] = (counts[rec.status] || 0) + 1;
    if (rec.provenance.length > 0 || rec.manualRef) withProvenance++;
    if (rec.privateExamples.length > 0) withPrivateExamples++;
    if (rec.privateExamples.length > 0 || publicExampleStems.has(stemA)) withAnyExample++;
  }

  overlay.totalVerbs = Object.keys(overlay.entries).length;
  overlay.countsByStatus = counts;
  overlay.withProvenance = withProvenance;
  overlay.withPrivateExamples = withPrivateExamples;
  overlay.withAnyExample = withAnyExample;
}

function computeAutoVerbStatus(meta: VerbMetaInfo | undefined, fb: VerbFreqBreakdown): VerbVerificationStatus {
  if (meta?.curated || fb.verifiedGlossHits > 0 || fb.parallelHits > 0) {
    return 'verified';
  }
  if (
    fb.documentHits > 0 ||
    fb.importedGlossHits > 0 ||
    fb.ancientBookHits > 0 ||
    fb.glossaryMdHits > 0 ||
    meta?.hasScholarlyMeta
  ) {
    return 'scholarly';
  }
  return 'draft';
}

/**
 * Rebuilds `<dataDir>/verb_dictionary_private_provenance.json` strictly on the local machine
 * by scanning `documents/`, `gloss_cache.json`, `parallel_editions.json`, `ancient_books.json`,
 * and `*_glossary.md` inside `dataDir`, while preserving any existing manual verifications & notes.
 */
export function rebuildVerbPrivateOverlay(opts?: {
  dataDir?: string;
  publicVerbDictPath?: string;
}): VerbPrivateOverlayFile {
  const dataDir = opts?.dataDir || getDataDir();
  const publicPath = resolvePublicVerbDictPath(opts?.publicVerbDictPath);
  if (!publicPath) {
    throw new Error('找不到公開《西夏語動詞檢索 Verbinator》底表（docs/webdata/tangut_verb_dictionary.json）。');
  }

  const publicDoc = JSON.parse(fs.readFileSync(publicPath, 'utf-8')) as {
    entries?: Array<{
      a: string;
      b?: string;
      curated?: boolean;
      dirFlex?: string;
      tplSlot?: string;
      tib?: string;
      note?: string;
      ex?: { tangut?: string };
    }>;
  };
  const publicEntries = Array.isArray(publicDoc.entries) ? publicDoc.entries : [];

  const verbMetaMap = new Map<string, VerbMetaInfo>();
  const stemIndex = new Map<string, StemLookup[]>();
  const publicExampleStems = new Set<string>();
  const accMap = new Map<string, Accumulator>();

  const registerGlyph = (glyph: string, stemA: string, role: 'A' | 'B') => {
    const ch = Array.from(glyph)[0];
    if (!ch) return;
    let list = stemIndex.get(ch);
    if (!list) {
      list = [];
      stemIndex.set(ch, list);
    }
    if (!list.some((x) => x.stemA === stemA && x.role === role)) {
      list.push({ stemA, role });
    }
  };

  for (const e of publicEntries) {
    if (!e || !e.a) continue;
    const hasPublicExample = Boolean(e.ex && e.ex.tangut);
    if (hasPublicExample) publicExampleStems.add(e.a);
    verbMetaMap.set(e.a, {
      a: e.a,
      b: e.b,
      curated: Boolean(e.curated),
      hasPublicExample,
      hasScholarlyMeta: Boolean(e.b || e.dirFlex || e.tplSlot || e.tib || e.note),
    });
    accMap.set(e.a, createAcc());
    registerGlyph(e.a, e.a, 'A');
    if (e.b) registerGlyph(e.b, e.a, 'B');
  }

  const existing = loadVerbPrivateOverlay(dataDir);

  // 1. Scan local documents (`<dataDir>/documents/*/doc.json`)
  const docsDir = path.join(dataDir, 'documents');
  if (fs.existsSync(docsDir)) {
    for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const docJsonPath = path.join(docsDir, entry.name, 'doc.json');
      if (!fs.existsSync(docJsonPath)) continue;
      try {
        const doc = JSON.parse(fs.readFileSync(docJsonPath, 'utf-8')) as {
          id?: string;
          title?: string;
          authors?: string;
          citation?: string;
          paragraphs?: Array<{
            id?: string;
            index?: number;
            source?: string;
            translation?: string;
            pageNumber?: number;
          }>;
        };
        const docId = doc.id || entry.name;
        const docLabel = formatDocLabel(doc.title, doc.authors, doc.citation);
        const docShelf = extractShelfmark(`${doc.title || ''} ${doc.citation || ''}`);
        const paragraphs = Array.isArray(doc.paragraphs) ? doc.paragraphs : [];
        const docSeenStems = new Set<string>();

        for (const p of paragraphs) {
          const combined = `${p.source || ''}\n${p.translation || ''}`;
          const hits = findVerbsInText(combined, stemIndex);
          if (hits.size === 0) continue;
          const refParts: string[] = [];
          if (typeof p.pageNumber === 'number' && p.pageNumber > 0) refParts.push(`p.${p.pageNumber}`);
          if (typeof p.index === 'number') refParts.push(`§${p.index + 1}`);
          const ref = refParts.join(' · ') || undefined;
          const pShelf = extractShelfmark(combined) || docShelf;

          for (const [stemA, c] of hits.entries()) {
            const acc = accMap.get(stemA);
            if (!acc) continue;
            acc.documentHits += c.total;
            acc.stemAHits += c.stemA;
            acc.stemBHits += c.stemB;
            bumpSource(acc, docLabel, c.total);
            if (!docSeenStems.has(stemA)) {
              docSeenStems.add(stemA);
              addProvenance(acc, {
                kind: 'document',
                label: docLabel,
                ref,
                shelfmark: pShelf,
                docId,
                paragraphId: p.id,
                paragraphIndex: p.index,
                status: 'imported',
                localOnly: true,
              });
            }
          }
        }
      } catch {
        // skip unreadable doc.json
      }
    }
  }

  // 2. Scan local parallel editions (`<dataDir>/parallel_editions.json`)
  const pePath = path.join(dataDir, 'parallel_editions.json');
  if (fs.existsSync(pePath)) {
    try {
      const editions = JSON.parse(fs.readFileSync(pePath, 'utf-8')) as Array<{
        title?: string;
        citation?: string;
        units?: Array<{
          ref?: string;
          label?: string;
          witnesses?: Record<string, string | { text?: string }>;
        }>;
      }>;
      if (Array.isArray(editions)) {
        for (const ed of editions) {
          const label = cleanSnippet(ed.title || ed.citation || '本機多語平行對勘本', 95);
          const edShelf = extractShelfmark(`${ed.title || ''} ${ed.citation || ''}`);
          for (const u of ed.units || []) {
            const w = u.witnesses || {};
            const getW = (k: string) => {
              const v = w[k];
              return typeof v === 'string' ? v : v && typeof v === 'object' ? v.text || '' : '';
            };
            const tangutText = getW('tangut') || getW('txg');
            if (!tangutText) continue;
            const hits = findVerbsInText(tangutText, stemIndex);
            if (hits.size === 0) continue;
            const chineseText = getW('chinese') || getW('zh') || getW('lzh');
            const tibetanText = getW('tibetan') || getW('bo');
            const unitRef = u.ref || u.label || undefined;
            const shelfmark = extractShelfmark(unitRef) || edShelf;

            for (const [stemA, c] of hits.entries()) {
              const acc = accMap.get(stemA);
              if (!acc) continue;
              acc.parallelHits += c.total;
              acc.stemAHits += c.stemA;
              acc.stemBHits += c.stemB;
              bumpSource(acc, label, c.total);
              addProvenance(acc, {
                kind: 'parallel_edition',
                label,
                ref: unitRef,
                shelfmark,
                status: 'verified',
                localOnly: true,
              });
              if (chineseText) {
                addExample(acc, {
                  tangut: tangutText,
                  chinese: chineseText,
                  tibetan: tibetanText || undefined,
                  source: label,
                  ref: unitRef,
                  status: 'verified',
                  localOnly: true,
                });
              }
            }
          }
        }
      }
    } catch {
      // ignore malformed parallel_editions.json
    }
  }

  // 3. Scan local ancient books (`<dataDir>/ancient_books.json`)
  scanAncientBooksForProvenance(dataDir, (txt, { label, ref, shelfmark, bookSeen }) => {
    const hits = findVerbsInText(txt, stemIndex);
    for (const [stemA, c] of hits.entries()) {
      const acc = accMap.get(stemA);
      if (!acc) continue;
      acc.ancientBookHits += c.total;
      acc.stemAHits += c.stemA;
      acc.stemBHits += c.stemB;
      bumpSource(acc, label, c.total);
      if (!bookSeen.has(stemA)) {
        bookSeen.add(stemA);
        addProvenance(acc, {
          kind: 'ancient_book',
          label,
          ref,
          shelfmark,
          status: 'imported',
          localOnly: true,
        });
      }
    }
  });

  // 4. Scan local Markdown glossaries (`<dataDir>/*_glossary.md`)
  scanGlossaryMarkdownsForProvenance(dataDir, ({ line, lineNumber, fileName, label, fileSeen }) => {
    const hits = findVerbsInText(line, stemIndex);
    for (const [stemA, c] of hits.entries()) {
      const acc = accMap.get(stemA);
      if (!acc) continue;
      acc.glossaryMdHits += c.total;
      acc.stemAHits += c.stemA;
      acc.stemBHits += c.stemB;
      bumpSource(acc, label, c.total);
      if (!fileSeen.has(stemA)) {
        fileSeen.add(stemA);
        addProvenance(acc, {
          kind: 'glossary_md',
          label,
          ref: `${fileName}:L${lineNumber}`,
          shelfmark: extractShelfmark(line),
          status: 'imported',
          localOnly: true,
        });
      }
    }
  });

  // 5. Scan local `gloss_cache.json`
  scanGlossCacheForProvenance(dataDir, (ctx) => {
    const hits = findVerbsInText(ctx.exText, stemIndex);
    for (const [stemA, c] of hits.entries()) {
      const acc = accMap.get(stemA);
      if (!acc) continue;
      acc.stemAHits += c.stemA;
      acc.stemBHits += c.stemB;
      recordGlossCacheHit(acc, c.total, ctx, { maxProvenance: 24, maxExamples: 12 });
    }
  });

  // 6. Assemble final entries, preserving manual verifications & notes
  const entriesOut: Record<string, VerbPrivateOverlayEntry> = {};
  for (const [stemA, meta] of verbMetaMap.entries()) {
    const acc = accMap.get(stemA)!;
    const prev = existing?.entries?.[stemA];
    const { provenance, privateExamples, topSources, totalLocalHits } = finalizeBaseAccumulator(acc);

    const freqBreakdown: VerbFreqBreakdown = {
      totalLocalHits,
      stemAHits: acc.stemAHits,
      stemBHits: acc.stemBHits,
      verifiedGlossHits: acc.verifiedGlossHits,
      importedGlossHits: acc.importedGlossHits,
      draftGlossHits: acc.draftGlossHits,
      documentHits: acc.documentHits,
      parallelHits: acc.parallelHits,
      ancientBookHits: acc.ancientBookHits,
      glossaryMdHits: acc.glossaryMdHits,
      topSources,
    };

    const autoStatus = computeAutoVerbStatus(meta, freqBreakdown);
    const keepManual = prev?.statusSource === 'manual';

    entriesOut[stemA] = {
      status: keepManual ? prev.status : autoStatus,
      statusSource: keepManual ? 'manual' : 'auto',
      provenance,
      freqBreakdown,
      privateExamples,
      ...(prev?.manualNote ? { manualNote: prev.manualNote } : {}),
      ...(prev?.manualRef ? { manualRef: prev.manualRef } : {}),
      ...(prev?.updatedAt ? { updatedAt: prev.updatedAt } : {}),
    };
  }

  const overlay: VerbPrivateOverlayFile = {
    version: 1,
    builtAt: new Date().toISOString(),
    totalVerbs: verbMetaMap.size,
    countsByStatus: { verified: 0, scholarly: 0, draft: 0 },
    withProvenance: 0,
    withPrivateExamples: 0,
    withAnyExample: 0,
    freqBasisZh:
      '公開底表 freq 為建庫時公開西夏語語料詞幹出現次數；本機考據層另實時統計您本機書庫中 ΣA／ΣB 雙詞幹分項命中次數與出處連結，僅存於本機私有目錄。',
    freqBasisEn:
      'Public freq reflects open Tangut corpus verb-stem counts at build time; the local private overlay additionally tracks local Stem-A / Stem-B hits, reader citations, and private notes strictly outside Git.',
    entries: entriesOut,
  };

  recomputeSummaryMeta(overlay, publicExampleStems);
  writeOverlayAtomically(getVerbOverlayPath(dataDir), overlay);
  return overlay;
}

export function updateVerbOverlayEntry(
  params: {
    stemA: string;
    status?: VerbVerificationStatus;
    resetManualStatus?: boolean;
    manualNote?: string;
    manualRef?: string;
  },
  opts?: { dataDir?: string; publicVerbDictPath?: string },
): { entry: VerbPrivateOverlayEntry; overlayMeta: Omit<VerbPrivateOverlayFile, 'entries'> } {
  const stemA = String(params.stemA || '').trim();
  if (!stemA) {
    throw new Error('缺少動詞詞幹（stemA）。');
  }
  const dataDir = opts?.dataDir || getDataDir();
  let overlay = loadVerbPrivateOverlay(dataDir);
  if (!overlay) {
    overlay = rebuildVerbPrivateOverlay(opts);
  }

  const cur: VerbPrivateOverlayEntry = overlay.entries[stemA] || {
    status: 'draft',
    statusSource: 'auto',
    provenance: [],
    freqBreakdown: {
      totalLocalHits: 0,
      stemAHits: 0,
      stemBHits: 0,
      verifiedGlossHits: 0,
      importedGlossHits: 0,
      draftGlossHits: 0,
      documentHits: 0,
      parallelHits: 0,
      ancientBookHits: 0,
      glossaryMdHits: 0,
      topSources: [],
    },
    privateExamples: [],
  };

  const next: VerbPrivateOverlayEntry = {
    ...cur,
    updatedAt: new Date().toISOString(),
  };

  const publicPath = resolvePublicVerbDictPath(opts?.publicVerbDictPath);
  const publicExampleStems = new Set<string>();
  let targetMeta: VerbMetaInfo | undefined;
  if (publicPath) {
    try {
      const pub = JSON.parse(fs.readFileSync(publicPath, 'utf-8')) as {
        entries?: Array<{
          a: string;
          b?: string;
          curated?: boolean;
          dirFlex?: string;
          tplSlot?: string;
          tib?: string;
          note?: string;
          ex?: { tangut?: string };
        }>;
      };
      for (const e of pub.entries || []) {
        if (e.ex && e.ex.tangut) publicExampleStems.add(e.a);
        if (e.a === stemA) {
          targetMeta = {
            a: e.a,
            b: e.b,
            curated: Boolean(e.curated),
            hasPublicExample: Boolean(e.ex && e.ex.tangut),
            hasScholarlyMeta: Boolean(e.b || e.dirFlex || e.tplSlot || e.tib || e.note),
          };
        }
      }
    } catch {
      // ignore
    }
  }

  if (params.resetManualStatus) {
    next.statusSource = 'auto';
    next.status = computeAutoVerbStatus(targetMeta, cur.freqBreakdown);
  } else if (params.status && ['verified', 'scholarly', 'draft'].includes(params.status)) {
    next.status = params.status;
    next.statusSource = 'manual';
  }

  if (params.manualNote !== undefined) {
    const cleaned = params.manualNote.trim();
    if (cleaned) next.manualNote = cleaned;
    else delete next.manualNote;
  }

  if (params.manualRef !== undefined) {
    const cleaned = params.manualRef.trim();
    if (cleaned) next.manualRef = cleaned;
    else delete next.manualRef;
  }

  overlay.entries[stemA] = next;
  recomputeSummaryMeta(overlay, publicExampleStems);
  writeOverlayAtomically(getVerbOverlayPath(dataDir), overlay);

  const { entries: _omit, ...overlayMeta } = overlay;
  void _omit;
  return { entry: next, overlayMeta };
}
