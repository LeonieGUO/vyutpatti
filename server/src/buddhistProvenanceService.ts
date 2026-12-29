import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDataDir } from './storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

const OVERLAY_FILENAME = 'buddhist_lexicon_private_provenance.json';
const TANGUT_SPAN_RE = /[\u{17000}-\u{187FF}\u{18D00}-\u{18D7F}]{2,}/gu;
const SHELFMARK_RE =
  /(?:Инв\.?\s*(?:№|No\.?)\s*\d+[A-Za-z0-9/\-]*|Tang\.?\s*\d+[A-Za-z0-9/\-]*|ТК\.?\s*\d+[A-Za-z0-9/\-]*|Or\.?\s*12380\/\d+[A-Za-z0-9/\-]*)/i;

interface CachedOverlay {
  filePath: string;
  mtimeMs: number;
  data: BuddhistPrivateOverlayFile;
}

let cachedOverlay: CachedOverlay | null = null;

export function getBuddhistOverlayPath(dataDirOverride?: string): string {
  return path.join(dataDirOverride || getDataDir(), OVERLAY_FILENAME);
}

function resolvePublicBuddhistLexiconPath(overridePath?: string): string | null {
  if (overridePath && fs.existsSync(overridePath)) return overridePath;
  const candidates = [
    path.resolve(__dirname, '../../docs/webdata/tangut_buddhist_lexicon.json'),
    path.resolve(__dirname, '../../client/dist/webdata/tangut_buddhist_lexicon.json'),
    path.resolve(process.cwd(), 'docs/webdata/tangut_buddhist_lexicon.json'),
    path.resolve(process.cwd(), 'client/dist/webdata/tangut_buddhist_lexicon.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function extractShelfmark(text?: string): string | undefined {
  if (!text) return undefined;
  const m = text.match(SHELFMARK_RE);
  return m ? m[0].replace(/\s+/g, ' ').trim() : undefined;
}

function buildHeadwordBuckets(headwords: string[]): {
  buckets: Map<number, Set<string>>;
  lengths: number[];
} {
  const buckets = new Map<number, Set<string>>();
  for (const hw of headwords) {
    const len = Array.from(hw).length;
    if (len < 2) continue;
    let set = buckets.get(len);
    if (!set) {
      set = new Set<string>();
      buckets.set(len, set);
    }
    set.add(hw);
  }
  const lengths = Array.from(buckets.keys()).sort((a, b) => b - a);
  return { buckets, lengths };
}

function findHeadwordsInText(
  text: string,
  buckets: Map<number, Set<string>>,
  lengths: number[],
): Map<string, number> {
  const counts = new Map<string, number>();
  if (!text) return counts;
  TANGUT_SPAN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TANGUT_SPAN_RE.exec(text)) !== null) {
    const chars = Array.from(match[0]);
    const spanLen = chars.length;
    for (const len of lengths) {
      if (len > spanLen) continue;
      const set = buckets.get(len);
      if (!set) continue;
      for (let i = 0; i <= spanLen - len; i++) {
        const sub = chars.slice(i, i + len).join('');
        if (set.has(sub)) {
          counts.set(sub, (counts.get(sub) || 0) + 1);
        }
      }
    }
  }
  return counts;
}

function extractFtFromGlossMarkdown(md?: string): string {
  if (!md) return '';
  const m = md.match(/^\s*\\ft\s+(.+)$/m);
  return m ? m[1].trim() : '';
}

function extractExFromGlossMarkdown(md?: string): string {
  if (!md) return '';
  const m = md.match(/^\s*\\ex\s+(.+)$/m);
  return m ? m[1].trim() : '';
}

function cleanSnippet(s: string, maxLen = 140): string {
  const oneLine = String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (oneLine.length <= maxLen) return oneLine;
  return `${oneLine.slice(0, maxLen - 1)}…`;
}

function formatDocLabel(title?: string, authors?: string, citation?: string): string {
  const parts: string[] = [];
  if (authors && authors.trim()) parts.push(authors.trim());
  if (title && title.trim()) parts.push(title.trim());
  const base = parts.join('：') || citation?.trim() || '本機文獻';
  return cleanSnippet(base, 110);
}

interface Accumulator {
  provenance: BuddhistProvenanceItem[];
  provKeys: Set<string>;
  examples: BuddhistPrivateExample[];
  exKeys: Set<string>;
  sourceCounts: Map<string, number>;
  verifiedGlossHits: number;
  importedGlossHits: number;
  draftGlossHits: number;
  documentHits: number;
  parallelHits: number;
  ancientBookHits: number;
  glossaryMdHits: number;
}

function createAcc(): Accumulator {
  return {
    provenance: [],
    provKeys: new Set<string>(),
    examples: [],
    exKeys: new Set<string>(),
    sourceCounts: new Map<string, number>(),
    verifiedGlossHits: 0,
    importedGlossHits: 0,
    draftGlossHits: 0,
    documentHits: 0,
    parallelHits: 0,
    ancientBookHits: 0,
    glossaryMdHits: 0,
  };
}

function addProvenance(acc: Accumulator, item: BuddhistProvenanceItem) {
  const key = `${item.kind}|${item.label}|${item.ref || ''}|${item.docId || ''}`;
  if (acc.provKeys.has(key)) return;
  acc.provKeys.add(key);
  acc.provenance.push(item);
}

function addExample(acc: Accumulator, ex: BuddhistPrivateExample) {
  const tangut = cleanSnippet(ex.tangut, 120);
  const chinese = cleanSnippet(ex.chinese, 160);
  if (!tangut || !chinese) return;
  if (acc.exKeys.has(tangut)) return;
  acc.exKeys.add(tangut);
  acc.examples.push({ ...ex, tangut, chinese });
}

function bumpSource(acc: Accumulator, label: string, count: number) {
  const clean = cleanSnippet(label, 64);
  acc.sourceCounts.set(clean, (acc.sourceCounts.get(clean) || 0) + count);
}

function rankProvenance(item: BuddhistProvenanceItem): number {
  let score = 0;
  if (item.kind === 'manual') score += 1000;
  else if (item.status === 'verified') score += 500;
  else if (item.kind === 'document') score += 420;
  else if (item.kind === 'parallel_edition') score += 390;
  else if (item.kind === 'ancient_book') score += 350;
  else if (item.kind === 'glossary_md') score += 320;
  else if (item.kind === 'gloss_corpus' && item.status === 'imported') score += 260;
  else score += 100;

  if (item.ref) score += 40;
  if (item.shelfmark) score += 30;
  if (item.docId) score += 20;
  return score;
}

function rankExample(ex: BuddhistPrivateExample): number {
  let score = 0;
  if (ex.status === 'verified') score += 500;
  else if (ex.status === 'imported') score += 300;
  else score += 100;
  if (ex.tibetan) score += 60;
  if (ex.ref) score += 30;
  const len = Array.from(ex.tangut).length;
  if (len >= 5 && len <= 36) score += 40;
  return score;
}

export function loadBuddhistPrivateOverlay(dataDirOverride?: string): BuddhistPrivateOverlayFile | null {
  const filePath = getBuddhistOverlayPath(dataDirOverride);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  try {
    const st = fs.statSync(filePath);
    if (cachedOverlay && cachedOverlay.filePath === filePath && cachedOverlay.mtimeMs === st.mtimeMs) {
      return cachedOverlay.data;
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as BuddhistPrivateOverlayFile;
    if (!parsed || typeof parsed !== 'object' || !parsed.entries) return null;
    cachedOverlay = { filePath, mtimeMs: st.mtimeMs, data: parsed };
    return parsed;
  } catch {
    return null;
  }
}

function writeOverlayAtomically(filePath: string, data: BuddhistPrivateOverlayFile): void {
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
  overlay: BuddhistPrivateOverlayFile,
  publicExampleHeadwords: Set<string>,
): void {
  const counts = { verified: 0, scholarly: 0, draft: 0 };
  let withProvenance = 0;
  let withPrivateExamples = 0;
  let withAnyExample = 0;

  for (const [hw, rec] of Object.entries(overlay.entries)) {
    counts[rec.status] = (counts[rec.status] || 0) + 1;
    if (rec.provenance.length > 0 || rec.manualRef) withProvenance++;
    if (rec.privateExamples.length > 0) withPrivateExamples++;
    if (rec.privateExamples.length > 0 || publicExampleHeadwords.has(hw)) withAnyExample++;
  }

  overlay.totalHeadwords = Object.keys(overlay.entries).length;
  overlay.countsByStatus = counts;
  overlay.withProvenance = withProvenance;
  overlay.withPrivateExamples = withPrivateExamples;
  overlay.withAnyExample = withAnyExample;
}

/**
 * Rebuilds `<dataDir>/buddhist_lexicon_private_provenance.json` strictly on the local machine
 * by scanning `documents/`, `gloss_cache.json`, `parallel_editions.json`, `ancient_books.json`,
 * and `*_glossary.md` inside `dataDir`, while preserving any existing manual verifications & notes.
 */
export function rebuildBuddhistPrivateOverlay(opts?: {
  dataDir?: string;
  publicLexiconPath?: string;
}): BuddhistPrivateOverlayFile {
  const dataDir = opts?.dataDir || getDataDir();
  const publicPath = resolvePublicBuddhistLexiconPath(opts?.publicLexiconPath);
  if (!publicPath) {
    throw new Error('找不到公開《西夏語佛教詞彙庫》底表（docs/webdata/tangut_buddhist_lexicon.json）。');
  }

  const publicDoc = JSON.parse(fs.readFileSync(publicPath, 'utf-8')) as {
    entries?: Array<{ t: string; ex?: { tangut?: string } }>;
  };
  const publicEntries = Array.isArray(publicDoc.entries) ? publicDoc.entries : [];
  const headwords = publicEntries.map((e) => e.t).filter(Boolean);
  const publicExampleHeadwords = new Set<string>(
    publicEntries.filter((e) => e.ex && e.ex.tangut).map((e) => e.t),
  );

  const { buckets, lengths } = buildHeadwordBuckets(headwords);
  const accMap = new Map<string, Accumulator>();
  for (const hw of headwords) accMap.set(hw, createAcc());

  // Preserve manual status & notes from previous overlay
  const existing = loadBuddhistPrivateOverlay(dataDir);

  // 1. Scan local Reader documents (`<dataDir>/documents/*/doc.json`)
  const docsDir = path.join(dataDir, 'documents');
  if (fs.existsSync(docsDir)) {
    for (const entry of fs.readdirSync(docsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const docPath = path.join(docsDir, entry.name, 'doc.json');
      if (!fs.existsSync(docPath)) continue;
      try {
        const doc = JSON.parse(fs.readFileSync(docPath, 'utf-8')) as {
          id?: string;
          title?: string;
          authors?: string;
          citation?: string;
          paragraphs?: Array<{
            id?: string;
            index?: number;
            source?: string;
            translation?: string;
            pageRange?: string;
          }>;
        };
        const docId = doc.id || entry.name;
        const label = formatDocLabel(doc.title, doc.authors, doc.citation);
        const docShelfmark = extractShelfmark(`${doc.title || ''} ${doc.citation || ''}`);
        const paragraphs = Array.isArray(doc.paragraphs) ? doc.paragraphs : [];

        for (let i = 0; i < paragraphs.length; i++) {
          const p = paragraphs[i];
          const srcText = p.source || '';
          const transText = p.translation || '';
          const combined = `${srcText}\n${transText}`;
          if (!TANGUT_SPAN_RE.test(combined)) continue;
          const hits = findHeadwordsInText(combined, buckets, lengths);
          if (hits.size === 0) continue;

          const pIdx = typeof p.index === 'number' ? p.index : i;
          const refParts: string[] = [];
          if (p.pageRange && p.pageRange.trim()) refParts.push(p.pageRange.trim());
          refParts.push(`§${pIdx + 1}`);
          const ref = refParts.join(' · ');
          const paraShelfmark = extractShelfmark(combined) || docShelfmark;

          // Extract candidate short Tangut sentence if paragraph contains usable paired translation
          const tangutSpans = srcText.match(TANGUT_SPAN_RE) || [];
          const bestTangutLine =
            srcText.length <= 120 && tangutSpans.length > 0
              ? srcText.trim()
              : tangutSpans.find((sp) => Array.from(sp).length >= 5) || '';

          for (const [hw, cnt] of hits.entries()) {
            const acc = accMap.get(hw);
            if (!acc) continue;
            acc.documentHits += cnt;
            bumpSource(acc, label, cnt);
            addProvenance(acc, {
              kind: 'document',
              label,
              ref,
              shelfmark: paraShelfmark,
              docId,
              paragraphId: p.id,
              paragraphIndex: pIdx,
              status: 'imported',
              localOnly: true,
            });
            if (bestTangutLine && bestTangutLine.includes(hw) && transText.trim() && transText.length <= 220) {
              addExample(acc, {
                tangut: bestTangutLine,
                chinese: transText.trim(),
                source: label,
                ref,
                status: 'imported',
                docId,
                paragraphId: p.id,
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
      const rawPe = JSON.parse(fs.readFileSync(pePath, 'utf-8')) as
        | Array<{
            id?: string;
            title?: string;
            citation?: string;
            units?: Array<{
              id?: string;
              index?: number;
              section?: string;
              witnesses?: Record<string, { text?: string; ref?: string } | string>;
            }>;
          }>
        | { editions?: unknown[] };
      const editions = Array.isArray(rawPe) ? rawPe : [];
      for (const ed of editions) {
        const label = cleanSnippet(ed.title || ed.citation || '平行對勘本', 100);
        const edShelf = extractShelfmark(`${ed.title || ''} ${ed.citation || ''}`);
        for (const u of ed.units || []) {
          const w = u.witnesses || {};
          const getText = (key: string): string => {
            const val = w[key];
            if (!val) return '';
            return typeof val === 'string' ? val : val.text || '';
          };
          const getRef = (key: string): string => {
            const val = w[key];
            return val && typeof val === 'object' ? val.ref || '' : '';
          };
          const tangutText = getText('tangut') || getText('txg');
          if (!tangutText) continue;
          const hits = findHeadwordsInText(tangutText, buckets, lengths);
          if (hits.size === 0) continue;

          const chineseText = getText('chinese') || getText('zh') || getText('zh_modern');
          const tibetanText = getText('tibetan') || getText('bo');
          const unitRef =
            [u.section, getRef('tangut') || getRef('txg'), u.id]
              .filter((x) => x && x.trim())
              .slice(0, 2)
              .join(' · ') || undefined;
          const shelfmark = extractShelfmark(`${unitRef || ''} ${tangutText}`) || edShelf;

          for (const [hw, cnt] of hits.entries()) {
            const acc = accMap.get(hw);
            if (!acc) continue;
            acc.parallelHits += cnt;
            bumpSource(acc, label, cnt);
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
    } catch {
      // ignore malformed parallel_editions.json
    }
  }

  // 3. Scan local ancient books (`<dataDir>/ancient_books.json`)
  const abPath = path.join(dataDir, 'ancient_books.json');
  if (fs.existsSync(abPath)) {
    try {
      const books = JSON.parse(fs.readFileSync(abPath, 'utf-8')) as Array<{
        title?: string;
        citation?: string;
        folios?: Array<{
          folioLabel?: string;
          section?: string;
          rightHalf?: Array<{ text?: string; folioRef?: string; label?: string }>;
          leftHalf?: Array<{ text?: string; folioRef?: string; label?: string }>;
        }>;
      }>;
      if (Array.isArray(books)) {
        for (const book of books) {
          const label = cleanSnippet(book.title || book.citation || '本機古籍豎排', 90);
          const bookShelf = extractShelfmark(`${book.title || ''} ${book.citation || ''}`);
          for (const folio of book.folios || []) {
            const cols = [...(folio.rightHalf || []), ...(folio.leftHalf || [])];
            for (const col of cols) {
              const txt = col.text || '';
              if (!txt) continue;
              const hits = findHeadwordsInText(txt, buckets, lengths);
              if (hits.size === 0) continue;
              const ref =
                col.folioRef ||
                [folio.section, folio.folioLabel ? `葉${folio.folioLabel}` : '', col.label]
                  .filter(Boolean)
                  .join(' · ') ||
                undefined;
              for (const [hw, cnt] of hits.entries()) {
                const acc = accMap.get(hw);
                if (!acc) continue;
                acc.ancientBookHits += cnt;
                bumpSource(acc, label, cnt);
                addProvenance(acc, {
                  kind: 'ancient_book',
                  label,
                  ref,
                  shelfmark: extractShelfmark(ref) || bookShelf,
                  status: 'imported',
                  localOnly: true,
                });
              }
            }
          }
        }
      }
    } catch {
      // ignore malformed ancient_books.json
    }
  }

  // 4. Scan local Markdown glossaries (`<dataDir>/*_glossary.md`)
  if (fs.existsSync(dataDir)) {
    for (const fileName of fs.readdirSync(dataDir)) {
      if (!fileName.endsWith('_glossary.md')) continue;
      const fullPath = path.join(dataDir, fileName);
      try {
        const mdLines = fs.readFileSync(fullPath, 'utf-8').split('\n');
        const headingLine = mdLines.find((l) => l.startsWith('# '))?.replace(/^#\s+/, '').trim();
        const label = cleanSnippet(headingLine || fileName, 90);
        for (let i = 0; i < mdLines.length; i++) {
          const line = mdLines[i];
          if (!TANGUT_SPAN_RE.test(line)) continue;
          const hits = findHeadwordsInText(line, buckets, lengths);
          for (const [hw, cnt] of hits.entries()) {
            const acc = accMap.get(hw);
            if (!acc) continue;
            acc.glossaryMdHits += cnt;
            bumpSource(acc, label, cnt);
            addProvenance(acc, {
              kind: 'glossary_md',
              label,
              ref: `${fileName}:L${i + 1}`,
              shelfmark: extractShelfmark(line),
              status: 'imported',
              localOnly: true,
            });
          }
        }
      } catch {
        // skip unreadable glossary md
      }
    }
  }

  // 5. Scan local `gloss_cache.json` (verified / reviewed / imported / draft)
  const gcPath = path.join(dataDir, 'gloss_cache.json');
  if (fs.existsSync(gcPath)) {
    try {
      const rawGc = JSON.parse(fs.readFileSync(gcPath, 'utf-8')) as
        | { entries?: Record<string, Record<string, unknown>> }
        | Record<string, Record<string, unknown>>;
      const gcMap =
        rawGc && typeof rawGc === 'object' && 'entries' in rawGc && rawGc.entries && typeof rawGc.entries === 'object'
          ? (rawGc.entries as Record<string, Record<string, unknown>>)
          : (rawGc as Record<string, Record<string, unknown>>);

      for (const rec of Object.values(gcMap)) {
        if (!rec || typeof rec !== 'object') continue;
        const rawStatus = String(rec.status || 'draft').toLowerCase();
        const normStatus: 'verified' | 'imported' | 'draft' =
          rawStatus === 'verified' || rawStatus === 'reviewed'
            ? 'verified'
            : rawStatus === 'imported'
              ? 'imported'
              : 'draft';

        const md = typeof rec.markdown === 'string' ? rec.markdown : '';
        const snippet = typeof rec.textSnippet === 'string' ? rec.textSnippet : '';
        const exText = snippet || extractExFromGlossMarkdown(md);
        if (!exText) continue;

        const hits = findHeadwordsInText(exText, buckets, lengths);
        if (hits.size === 0) continue;

        const sourceDoc = typeof rec.sourceDoc === 'string' && rec.sourceDoc.trim() ? rec.sourceDoc.trim() : '本機語料庫';
        const ft = extractFtFromGlossMarkdown(md);
        const shelfmark = extractShelfmark(sourceDoc);
        const parallels = rec.parallels && typeof rec.parallels === 'object'
          ? (rec.parallels as Record<string, string>)
          : undefined;
        const tibParallel = parallels?.tibetan || parallels?.bo || undefined;

        for (const [hw, cnt] of hits.entries()) {
          const acc = accMap.get(hw);
          if (!acc) continue;
          if (normStatus === 'verified') acc.verifiedGlossHits += cnt;
          else if (normStatus === 'imported') acc.importedGlossHits += cnt;
          else acc.draftGlossHits += cnt;

          bumpSource(acc, sourceDoc, cnt);

          if (normStatus !== 'draft' || acc.provenance.length < 3) {
            addProvenance(acc, {
              kind: 'gloss_corpus',
              label: cleanSnippet(sourceDoc, 100),
              shelfmark,
              status: normStatus,
              localOnly: true,
            });
          }

          if (ft && exText.length <= 130) {
            addExample(acc, {
              tangut: exText,
              chinese: ft,
              tibetan: tibParallel,
              source: cleanSnippet(sourceDoc, 90),
              status: normStatus,
              localOnly: true,
            });
          }
        }
      }
    } catch {
      // ignore unreadable gloss_cache.json
    }
  }

  // 6. Assemble final entries, merging preserved manual verifications & notes
  const entriesOut: Record<string, BuddhistPrivateOverlayEntry> = {};
  for (const hw of headwords) {
    const acc = accMap.get(hw)!;
    const prev = existing?.entries?.[hw];

    const provenance = acc.provenance
      .sort((a, b) => rankProvenance(b) - rankProvenance(a))
      .slice(0, 8);

    const privateExamples = acc.examples
      .sort((a, b) => rankExample(b) - rankExample(a))
      .slice(0, 3);

    const topSources = Array.from(acc.sourceCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([label, count]) => ({ label, count }));

    const totalLocalHits =
      acc.verifiedGlossHits +
      acc.importedGlossHits +
      acc.draftGlossHits +
      acc.documentHits +
      acc.parallelHits +
      acc.ancientBookHits +
      acc.glossaryMdHits;

    let autoStatus: BuddhistVerificationStatus = 'draft';
    if (acc.verifiedGlossHits > 0 || acc.parallelHits > 0) {
      autoStatus = 'verified';
    } else if (
      acc.documentHits > 0 ||
      acc.importedGlossHits > 0 ||
      acc.ancientBookHits > 0 ||
      acc.glossaryMdHits > 0
    ) {
      autoStatus = 'scholarly';
    }

    const keepManual = prev?.statusSource === 'manual';
    entriesOut[hw] = {
      status: keepManual ? prev.status : autoStatus,
      statusSource: keepManual ? 'manual' : 'auto',
      provenance,
      freqBreakdown: {
        totalLocalHits,
        verifiedGlossHits: acc.verifiedGlossHits,
        importedGlossHits: acc.importedGlossHits,
        draftGlossHits: acc.draftGlossHits,
        documentHits: acc.documentHits,
        parallelHits: acc.parallelHits,
        ancientBookHits: acc.ancientBookHits,
        glossaryMdHits: acc.glossaryMdHits,
        topSources,
      },
      privateExamples,
      ...(prev?.manualNote ? { manualNote: prev.manualNote } : {}),
      ...(prev?.manualRef ? { manualRef: prev.manualRef } : {}),
      ...(prev?.updatedAt ? { updatedAt: prev.updatedAt } : {}),
    };
  }

  const overlay: BuddhistPrivateOverlayFile = {
    version: 1,
    builtAt: new Date().toISOString(),
    totalHeadwords: headwords.length,
    countsByStatus: { verified: 0, scholarly: 0, draft: 0 },
    withProvenance: 0,
    withPrivateExamples: 0,
    withAnyExample: 0,
    freqBasisZh:
      '公開底表 freq 為詞庫建置時跨佛典語料出現次；本機考據層另實時統計您本機書庫（審定／匯入／初稿語料、閱讀器論文、平行對勘本與古籍豎排）的分項出現次數，僅存於本機私有目錄。',
    freqBasisEn:
      'Public freq reflects historical Buddhist corpus counts at build time; the local private overlay additionally tracks exact breakdowns across your local library (verified/imported/draft glosses, reader papers, parallel editions, and ancient books) strictly outside Git.',
    entries: entriesOut,
  };

  recomputeSummaryMeta(overlay, publicExampleHeadwords);
  writeOverlayAtomically(getBuddhistOverlayPath(dataDir), overlay);
  return overlay;
}

/**
 * Updates manual verification status or private scholarly notes/references for a single headword,
 * persisting strictly inside `<dataDir>/buddhist_lexicon_private_provenance.json`.
 */
export function updateBuddhistOverlayEntry(
  params: {
    headword: string;
    status?: BuddhistVerificationStatus;
    resetManualStatus?: boolean;
    manualNote?: string;
    manualRef?: string;
  },
  opts?: { dataDir?: string; publicLexiconPath?: string },
): { entry: BuddhistPrivateOverlayEntry; overlayMeta: Omit<BuddhistPrivateOverlayFile, 'entries'> } {
  const hw = String(params.headword || '').trim();
  if (!hw) {
    throw new Error('缺少詞頭（headword）。');
  }
  const dataDir = opts?.dataDir || getDataDir();
  let overlay = loadBuddhistPrivateOverlay(dataDir);
  if (!overlay) {
    overlay = rebuildBuddhistPrivateOverlay(opts);
  }

  const cur: BuddhistPrivateOverlayEntry = overlay.entries[hw] || {
    status: 'draft',
    statusSource: 'auto',
    provenance: [],
    freqBreakdown: {
      totalLocalHits: 0,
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

  const next: BuddhistPrivateOverlayEntry = {
    ...cur,
    updatedAt: new Date().toISOString(),
  };

  if (params.resetManualStatus) {
    next.statusSource = 'auto';
    if (cur.freqBreakdown.verifiedGlossHits > 0 || cur.freqBreakdown.parallelHits > 0) {
      next.status = 'verified';
    } else if (
      cur.freqBreakdown.documentHits > 0 ||
      cur.freqBreakdown.importedGlossHits > 0 ||
      cur.freqBreakdown.ancientBookHits > 0 ||
      cur.freqBreakdown.glossaryMdHits > 0
    ) {
      next.status = 'scholarly';
    } else {
      next.status = 'draft';
    }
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

  overlay.entries[hw] = next;

  const publicPath = resolvePublicBuddhistLexiconPath(opts?.publicLexiconPath);
  const publicExampleHeadwords = new Set<string>();
  if (publicPath) {
    try {
      const pub = JSON.parse(fs.readFileSync(publicPath, 'utf-8')) as {
        entries?: Array<{ t: string; ex?: { tangut?: string } }>;
      };
      for (const e of pub.entries || []) {
        if (e.ex && e.ex.tangut) publicExampleHeadwords.add(e.t);
      }
    } catch {
      // ignore
    }
  }

  recomputeSummaryMeta(overlay, publicExampleHeadwords);
  writeOverlayAtomically(getBuddhistOverlayPath(dataDir), overlay);

  const { entries: _omit, ...overlayMeta } = overlay;
  void _omit;
  return { entry: next, overlayMeta };
}
