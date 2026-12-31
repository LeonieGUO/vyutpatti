import type { AncientBookEdition } from './ancientBookService.js';
import {
  computeTexStats,
  isTangutCp,
  parseGlossFenceBlocks,
  type ManuscriptTexExportStats,
} from './manuscriptTexFormatters.js';

const ZERO_WIDTH_CHAR_RE = /^[\p{Mn}\p{Me}\p{Cf}]$/u;

function isEastAsianWideCp(cp: number): boolean {
  return (
    isTangutCp(cp) ||
    cp === 0x16fe0 ||
    (cp >= 0x1100 && cp <= 0x115f) ||
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3040 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe19) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff01 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

/**
 * Computes terminal / monospace display width (East Asian Wide + Tangut = 2,
 * combining diacritics such as U+0331 in GX2024.11 IPA = 0, Latin/IPA/ASCII = 1).
 */
export function visualDisplayWidth(text: string): number {
  let width = 0;
  for (const ch of text || '') {
    if (ZERO_WIDTH_CHAR_RE.test(ch)) continue;
    const cp = ch.codePointAt(0) || 0;
    if (
      cp === 0x0f71 ||
      (cp >= 0x0f72 && cp <= 0x0f84) ||
      cp === 0x0f86 ||
      cp === 0x0f87 ||
      (cp >= 0x0f90 && cp <= 0x0fbc)
    ) {
      continue;
    }
    width += isEastAsianWideCp(cp) ? 2 : 1;
  }
  return width;
}

function padVisualRight(text: string, targetWidth: number): string {
  const w = visualDisplayWidth(text);
  return w >= targetWidth ? text : text + ' '.repeat(targetWidth - w);
}

export interface AlignedTxtFormatOptions {
  showExampleHeader?: boolean;
  includeTranslation?: boolean;
  columnGap?: number;
  fallbackLabel?: string;
}

export function formatAlignedGlossMarkdownToTxt(
  glossMarkdown: string,
  opts?: AlignedTxtFormatOptions,
): { txt: string; count: number } {
  const showHeader = opts?.showExampleHeader !== false;
  const includeTranslation = opts?.includeTranslation !== false;
  const gapSpaces = ' '.repeat(Math.max(1, Math.min(8, Math.round(opts?.columnGap ?? 2))));

  const blocks: string[] = [];
  for (const { numLabel, exText, ft, tiers } of parseGlossFenceBlocks(glossMarkdown, true)) {
    if (tiers.length === 0 && !exText) continue;

    const colCount = tiers.reduce((acc, t) => Math.max(acc, t.tokens.length), 0);
    const colWidths: number[] = Array.from({ length: colCount }, (_, idx) => {
      let maxW = 0;
      for (const tier of tiers) {
        const tok = tier.tokens[idx] ?? '';
        const w = visualDisplayWidth(tok);
        if (w > maxW) maxW = w;
      }
      return maxW;
    });

    const outLines: string[] = [];
    const effectiveNum = numLabel || opts?.fallbackLabel || '';
    if (showHeader && effectiveNum) outLines.push(`[${effectiveNum}]`);

    const rawOriginal = exText || (tiers[0] ? tiers[0].tokens.join('') : '');
    if (rawOriginal) outLines.push(rawOriginal);

    for (const tier of tiers) {
      const row = colWidths
        .map((w, idx) => padVisualRight(tier.tokens[idx] ?? '', w))
        .join(gapSpaces)
        .trimEnd();
      outLines.push(row);
    }

    if (includeTranslation && ft) outLines.push(`譯文：${ft}`);
    blocks.push(outLines.join('\n'));
  }

  return { txt: blocks.join('\n\n'), count: blocks.length };
}

export interface ManuscriptTxtExportOptions {
  book: AncientBookEdition;
  scope: 'folio' | 'book';
  folioNumber?: number;
  halfFilter?: 'both' | 'right' | 'left';
  showExampleHeader?: boolean;
  includeTranslation?: boolean;
  includeFolioHeaders?: boolean;
  columnGap?: number;
  glossEntries?: Array<{ key: string; glossMarkdown: string; location?: string }>;
}

export function buildManuscriptCollationTxtWithMeta(opts: ManuscriptTxtExportOptions): {
  txt: string;
  stats: ManuscriptTexExportStats;
} {
  const showExampleHeader = opts.showExampleHeader !== false;
  const includeTranslation = opts.includeTranslation !== false;
  const includeFolioHeaders = opts.includeFolioHeaders !== false;
  const columnGap = Math.max(1, Math.min(8, Math.round(opts.columnGap ?? 2)));

  const entryMap = new Map<string, { glossMarkdown: string; location?: string }>();
  for (const e of opts.glossEntries || []) {
    if (e && e.key) entryMap.set(e.key, e);
  }

  const folios =
    opts.scope === 'folio' && typeof opts.folioNumber === 'number'
      ? opts.book.folios.filter((f) => f.folioNumber === opts.folioNumber)
      : opts.book.folios;
  const targetFolios = folios.length > 0 ? folios : opts.book.folios.slice(0, 1);

  const sections: string[] = [];
  if (includeFolioHeaders) {
    const titleLines = [opts.book.title];
    if (opts.book.tangutTitle) titleLines.push(opts.book.tangutTitle);
    if (opts.book.subtitle) titleLines.push(opts.book.subtitle);
    sections.push(titleLines.join('\n'));
  }

  const emittedGlobalKeys = new Set<string>();
  let totalColumns = 0;
  let totalGlossBlocks = 0;

  for (const folio of targetFolios) {
    const parts: string[] = [];
    if (includeFolioHeaders) {
      parts.push(`=== 第 ${folio.folioLabel} 葉${folio.section ? ` · ${folio.section}` : ''} ===`);
    }

    const rightCols = opts.halfFilter === 'left' ? [] : folio.rightHalf || [];
    const leftCols = opts.halfFilter === 'right' ? [] : folio.leftHalf || [];
    totalColumns += rightCols.length + leftCols.length;

    const seenKeys = new Set<string>();
    const colBlocks: string[] = [];
    for (const col of [...rightCols, ...leftCols]) {
      let emittedForCol = false;
      for (const k of col.entryKeys || []) {
        if (!k || seenKeys.has(k)) continue;
        seenKeys.add(k);
        emittedGlobalKeys.add(k);
        const hit = entryMap.get(k);
        if (hit?.glossMarkdown) {
          const converted = formatAlignedGlossMarkdownToTxt(hit.glossMarkdown, {
            showExampleHeader,
            includeTranslation,
            columnGap,
            fallbackLabel: col.label || `葉${folio.folioLabel}`,
          });
          if (converted.txt) {
            colBlocks.push(converted.txt);
            totalGlossBlocks += converted.count;
            emittedForCol = true;
          }
        }
      }
      if (!emittedForCol && col.text?.trim()) {
        const fallbackLines: string[] = [];
        if (showExampleHeader && col.label) fallbackLines.push(`[${col.label}]`);
        fallbackLines.push(col.text.trim());
        colBlocks.push(fallbackLines.join('\n'));
      }
    }

    if (colBlocks.length > 0) parts.push(colBlocks.join('\n\n'));
    if (parts.length > 0) sections.push(parts.join('\n\n'));
  }

  if (opts.scope === 'book' && (opts.glossEntries?.length || 0) > 0) {
    const extraBlocks: string[] = [];
    for (const e of opts.glossEntries || []) {
      if (!e?.key || emittedGlobalKeys.has(e.key)) continue;
      emittedGlobalKeys.add(e.key);
      if (e.glossMarkdown) {
        const converted = formatAlignedGlossMarkdownToTxt(e.glossMarkdown, {
          showExampleHeader,
          includeTranslation,
          columnGap,
          fallbackLabel: e.location || e.key,
        });
        if (converted.txt) {
          extraBlocks.push(converted.txt);
          totalGlossBlocks += converted.count;
        }
      }
    }
    if (extraBlocks.length > 0) {
      const extraSection = includeFolioHeaders
        ? `=== 其餘語料條目 ===\n\n${extraBlocks.join('\n\n')}`
        : extraBlocks.join('\n\n');
      sections.push(extraSection);
    }
  }

  const txt = sections.join('\n\n') + '\n';
  return {
    txt,
    stats: computeTexStats(txt, targetFolios.length, totalColumns, totalGlossBlocks),
  };
}
