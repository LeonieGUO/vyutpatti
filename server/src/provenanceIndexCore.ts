import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  BuddhistPrivateExample,
  BuddhistProvenanceItem,
} from '../../shared/dist/contracts/tangutLexiconContracts.js';

export const SHELFMARK_RE =
  /(?:Инв\.?\s*(?:№|No\.?)\s*\d+[A-Za-z0-9/\-]*|Tang\.?\s*\d+[A-Za-z0-9/\-]*|ТК\.?\s*\d+[A-Za-z0-9/\-]*|Or\.?\s*12380\/\d+[A-Za-z0-9/\-]*)/i;

export function extractShelfmark(text?: string): string | undefined {
  if (!text) return undefined;
  const m = text.match(SHELFMARK_RE);
  return m ? m[0].replace(/\s+/g, ' ').trim() : undefined;
}

export function extractFtFromGlossMarkdown(md?: string): string {
  if (!md) return '';
  const m = md.match(/^\s*\\ft\s+(.+)$/m);
  return m ? m[1].trim() : '';
}

export function extractExFromGlossMarkdown(md?: string): string {
  if (!md) return '';
  const m = md.match(/^\s*\\ex\s+(.+)$/m);
  return m ? m[1].trim() : '';
}

export function cleanSnippet(s: string, maxLen = 140): string {
  const oneLine = String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (oneLine.length <= maxLen) return oneLine;
  return `${oneLine.slice(0, maxLen - 1)}…`;
}

export function formatDocLabel(title?: string, authors?: string, citation?: string): string {
  const parts: string[] = [];
  if (authors && authors.trim()) parts.push(authors.trim());
  if (title && title.trim()) parts.push(title.trim());
  const base = parts.join('：') || citation?.trim() || '本機文獻';
  return cleanSnippet(base, 110);
}

export interface BaseProvenanceAcc {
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

export function createBaseProvenanceAcc(): BaseProvenanceAcc {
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

export function addProvenanceItem(
  acc: BaseProvenanceAcc,
  item: BuddhistProvenanceItem,
  maxItems?: number,
): void {
  const key = `${item.kind}|${item.label}|${item.ref || ''}|${item.docId || ''}`;
  if (acc.provKeys.has(key)) return;
  if (maxItems && acc.provenance.length >= maxItems && item.kind !== 'manual') return;
  acc.provKeys.add(key);
  acc.provenance.push(item);
}

export function addPrivateExample(
  acc: BaseProvenanceAcc,
  ex: BuddhistPrivateExample,
  maxExamples?: number,
): void {
  const tangut = cleanSnippet(ex.tangut, 120);
  const chinese = cleanSnippet(ex.chinese, 160);
  if (!tangut || !chinese) return;
  if (acc.exKeys.has(tangut)) return;
  if (maxExamples && acc.examples.length >= maxExamples && ex.status !== 'verified') return;
  acc.exKeys.add(tangut);
  acc.examples.push({ ...ex, tangut, chinese });
}

export function bumpProvenanceSource(acc: BaseProvenanceAcc, label: string, count: number): void {
  const clean = cleanSnippet(label, 64);
  acc.sourceCounts.set(clean, (acc.sourceCounts.get(clean) || 0) + count);
}

export function rankProvenance(item: BuddhistProvenanceItem): number {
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

export function rankExample(ex: BuddhistPrivateExample): number {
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

export function finalizeBaseAccumulator(acc: BaseProvenanceAcc): {
  provenance: BuddhistProvenanceItem[];
  privateExamples: BuddhistPrivateExample[];
  topSources: Array<{ label: string; count: number }>;
  totalLocalHits: number;
} {
  const provenance = acc.provenance.toSorted((a, b) => rankProvenance(b) - rankProvenance(a)).slice(0, 8);
  const privateExamples = acc.examples.toSorted((a, b) => rankExample(b) - rankExample(a)).slice(0, 3);
  const topSources = Array.from(acc.sourceCounts.entries())
    .toSorted((a, b) => b[1] - a[1])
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
  return { provenance, privateExamples, topSources, totalLocalHits };
}

export function scanAncientBooksForProvenance<TAcc extends BaseProvenanceAcc>(
  dataDir: string,
  onColumnText: (
    text: string,
    ctx: { label: string; ref?: string; shelfmark?: string; bookSeen: Set<string> },
    accLookup?: Map<string, TAcc>,
  ) => void,
): void {
  const abPath = path.join(dataDir, 'ancient_books.json');
  if (!fs.existsSync(abPath)) return;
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
    if (!Array.isArray(books)) return;
    for (const book of books) {
      const label = cleanSnippet(book.title || book.citation || '本機古籍豎排', 90);
      const bookShelf = extractShelfmark(`${book.title || ''} ${book.citation || ''}`);
      const bookSeen = new Set<string>();
      for (const folio of book.folios || []) {
        const cols = [...(folio.rightHalf || []), ...(folio.leftHalf || [])];
        for (const col of cols) {
          const txt = col.text || '';
          if (!txt) continue;
          const ref =
            col.folioRef ||
            [folio.section, folio.folioLabel ? `葉${folio.folioLabel}` : '', col.label]
              .filter(Boolean)
              .join(' · ') ||
            undefined;
          onColumnText(txt, {
            label,
            ref,
            shelfmark: extractShelfmark(ref) || bookShelf,
            bookSeen,
          });
        }
      }
    }
  } catch {
    // ignore malformed ancient_books.json
  }
}

export function scanGlossaryMarkdownsForProvenance(
  dataDir: string,
  onLine: (ctx: {
    line: string;
    lineNumber: number;
    fileName: string;
    label: string;
    fileSeen: Set<string>;
  }) => void,
): void {
  if (!fs.existsSync(dataDir)) return;
  for (const fileName of fs.readdirSync(dataDir)) {
    if (!fileName.endsWith('_glossary.md')) continue;
    const fullPath = path.join(dataDir, fileName);
    try {
      const mdLines = fs.readFileSync(fullPath, 'utf-8').split('\n');
      const headingLine = mdLines.find((l) => l.startsWith('# '))?.replace(/^#\s+/, '').trim();
      const label = cleanSnippet(headingLine || fileName, 90);
      const fileSeen = new Set<string>();
      for (let i = 0; i < mdLines.length; i++) {
        onLine({ line: mdLines[i], lineNumber: i + 1, fileName, label, fileSeen });
      }
    } catch {
      // skip unreadable glossary md
    }
  }
}

export function scanGlossCacheForProvenance(
  dataDir: string,
  onEntry: (ctx: {
    exText: string;
    ft: string;
    sourceDoc: string;
    shelfmark?: string;
    tibParallel?: string;
    normStatus: 'verified' | 'imported' | 'draft';
  }) => void,
): void {
  const gcPath = path.join(dataDir, 'gloss_cache.json');
  if (!fs.existsSync(gcPath)) return;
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

      const sourceDoc =
        typeof rec.sourceDoc === 'string' && rec.sourceDoc.trim() ? rec.sourceDoc.trim() : '本機語料庫';
      const ft = extractFtFromGlossMarkdown(md);
      const shelfmark = extractShelfmark(sourceDoc);
      const parallels =
        rec.parallels && typeof rec.parallels === 'object'
          ? (rec.parallels as Record<string, string>)
          : undefined;
      const tibParallel = parallels?.tibetan || parallels?.bo || undefined;

      onEntry({ exText, ft, sourceDoc, shelfmark, tibParallel, normStatus });
    }
  } catch {
    // ignore unreadable gloss_cache.json
  }
}

export function recordGlossCacheHit(
  acc: BaseProvenanceAcc,
  count: number,
  ctx: {
    exText: string;
    ft: string;
    sourceDoc: string;
    shelfmark?: string;
    tibParallel?: string;
    normStatus: 'verified' | 'imported' | 'draft';
  },
  limits?: { maxProvenance?: number; maxExamples?: number },
): void {
  if (ctx.normStatus === 'verified') acc.verifiedGlossHits += count;
  else if (ctx.normStatus === 'imported') acc.importedGlossHits += count;
  else acc.draftGlossHits += count;
  bumpProvenanceSource(acc, ctx.sourceDoc, count);
  if (ctx.normStatus !== 'draft' || acc.provenance.length < 3) {
    addProvenanceItem(
      acc,
      {
        kind: 'gloss_corpus',
        label: cleanSnippet(ctx.sourceDoc, 100),
        shelfmark: ctx.shelfmark,
        status: ctx.normStatus,
        localOnly: true,
      },
      limits?.maxProvenance,
    );
  }
  if (ctx.ft && ctx.exText.length <= 130) {
    addPrivateExample(
      acc,
      {
        tangut: ctx.exText,
        chinese: ctx.ft,
        tibetan: ctx.tibParallel,
        source: cleanSnippet(ctx.sourceDoc, 90),
        status: ctx.normStatus,
        localOnly: true,
      },
      limits?.maxExamples,
    );
  }
}
