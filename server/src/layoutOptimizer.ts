import type { DocumentRecord, ParagraphItem, ParagraphKind } from './types.js';

// Tangut, Tibetan, Devanagari script range checks
const TANGUT_RE = /[\u{17000}-\u{187FF}\u{18800}-\u{18AFF}\u{18D00}-\u{18D7F}]/u;
const ANCIENT_SCRIPT_LINE_RE = /[\u{17000}-\u{187FF}\u0F00-\u0FFF\u0900-\u097F]/u;
const CJK_CHAR_RE = /[\u4E00-\u9FFF\u3400-\u4DBF\u3000-\u303F\uFF00-\uFFEF]/;
const UNICODE_BULLET_RE = /^\s*[•◦▪▫▸▹‣●○■□◆◇]\s+/;
const MARKDOWN_LIST_RE = /^\s*(?:[-*+]|\d+\.)\s+/;
const EXAMPLE_NUM_RE = /^\(\d+[a-z]?\)(?:\s|$)/;
const SUB_EXAMPLE_RE = /^[a-z]\.\s+/;
const TABLE_CAPTION_RE = /^(?:\*\*)?(?:Table|Tab\.|表)\s*(?:\d+[A-Za-z.-]*)?\s*[:：.]/i;
const CITATION_START_RE =
  /^(?:Cf\.\s+|See\s+(?:also\s+)?|參考文獻[：:]|参考文献[：:]|參見[：:]|参见[：:]|[A-Z][A-Za-zÀ-ÖØ-öø-ÿ.\-–‑]+\s+[A-ZÀ-ÖØ-Þ]{2,}(?:\/[A-ZÀ-ÖØ-Þ]{2,})?\s+(?:19|20)\d{2}\b|[A-ZÀ-ÖØ-Þ]{2,}(?:\s+[A-ZÀ-ÖØ-Þ]{2,})?,\s+[A-Z][A-Za-zÀ-ÖØ-öø-ÿ.\-–‑\s]+(?:19|20)\d{2}\b|[\u4E00-\u9FFF]{2,4}（[A-Za-z\s.\-–‑]+）\s*(?:19|20)\d{2}[：:])/;
const BIB_ENTRY_RE =
  /^(?:[-*]\s+)?(?:[A-ZÀ-ÖØ-Þ]{2,}[A-Za-zÀ-ÖØ-öø-ÿ\-–‑]*,\s+[A-Z][^:\n]{1,55}(?:19|20)\d{2}[a-z]?(?:\s*\([^)]+\)|\s+in\s+press)?\s*[:：]|[\u4E00-\u9FFF]{2,4}（[^）]+）\s*(?:19|20)\d{2})/;
const INTERLINEAR_IPA_RE =
  /[¹²⁰³⁴⁵⁶⁷⁸⁹ɨəɣŋɲɳʈɖɕʑʂʐʔʕˑ̱̣̃ʰʷʲ‑-]\S*\s+\S*[¹²⁰³⁴⁵⁶⁷⁸⁹ɨəɣŋɲɳʈɖɕʑʂʐʔʕˑ̱̣̃]/;
const LEIPZIG_GLOSS_TAG_RE =
  /\b(?:DIR[12]?|PFV|IPFV|OPT|NEG|POT|FOC|TOP|ERG|ABS|GEN|DAT|LOC|INS|COM|ABL|ALL|PAT|AGT|NMLZ|CAUS|APPL|PASS|REFL|RECP|QUOT|SFP|COP|AUX|NEG|1SG|2SG|3SG|1PL|2PL|3PL|TRANSLOC|CISLOC|OUTSIDE|INSIDE|CONJ|SEQ|DEM)\b/;
const QUOTE_TRANSLATION_RE = /^[‘'“"「『]/;

/**
 * Estimates monospace visual width of a string (CJK / Tangut wide chars = 2, others = 1).
 */
export function visualWidth(str: string): number {
  let w = 0;
  for (const ch of str) {
    const cp = ch.codePointAt(0) ?? 0;
    if (
      (cp >= 0x17000 && cp <= 0x18dff) ||
      (cp >= 0x4e00 && cp <= 0x9fff) ||
      (cp >= 0x3400 && cp <= 0x4dbf) ||
      (cp >= 0x3000 && cp <= 0x303f) ||
      (cp >= 0xff00 && cp <= 0xffef)
    ) {
      w += 2;
    } else if (
      (cp >= 0x0300 && cp <= 0x036f) || // combining diacritics
      (cp >= 0x1ab0 && cp <= 0x1aff) ||
      (cp >= 0x1dc0 && cp <= 0x1dff) ||
      (cp >= 0xfe20 && cp <= 0xfe2f)
    ) {
      w += 0;
    } else {
      w += 1;
    }
  }
  return w;
}

function padCell(text: string, targetWidth: number, align: 'left' | 'center' | 'right'): string {
  const w = visualWidth(text);
  const diff = Math.max(0, targetWidth - w);
  if (diff === 0) return text;
  if (align === 'right') return ' '.repeat(diff) + text;
  if (align === 'center') {
    const left = Math.floor(diff / 2);
    const right = diff - left;
    return ' '.repeat(left) + text + ' '.repeat(right);
  }
  return text + ' '.repeat(diff);
}

function splitPipeRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);
  // Split on unescaped |
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
      cur += '\\|';
      i += 1;
    } else if (trimmed[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += trimmed[i];
    }
  }
  cells.push(cur.trim());
  return cells;
}

function isGfmSeparatorRow(line: string): boolean {
  const cells = splitPipeRow(line);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function parseSeparatorAligns(line: string): Array<'left' | 'center' | 'right' | null> {
  return splitPipeRow(line).map((c) => {
    const t = c.trim();
    const l = t.startsWith(':');
    const r = t.endsWith(':');
    if (l && r) return 'center';
    if (r) return 'right';
    if (l) return 'left';
    return null;
  });
}

function inferColumnAlignment(
  header: string,
  values: string[],
  explicit?: 'left' | 'center' | 'right' | null,
): 'left' | 'center' | 'right' {
  if (explicit) return explicit;
  const nonEmpty = values.map((v) => v.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return 'left';

  // Pure numeric / percentage / page / count column -> right
  const allNumeric = nonEmpty.every((v) => /^[+-]?\d+(?:[.,]\d+)?%?$/.test(v));
  if (allNumeric) return 'right';

  // Short codes / series / slots / person labels -> center
  const allShortCodes =
    nonEmpty.every(
      (v) =>
        /^(?:[IVX]{1,4}|[+-‑-]?\d+|0|\.{2,3}|[123](?:SG|PL|DU)|A→P|Ø|Σ[AB]|—|-)$/.test(v) ||
        (visualWidth(v) <= 5 && !/[\u4E00-\u9FFF]{3,}/.test(v)),
    ) && visualWidth(header.trim()) <= 10;
  if (allShortCodes) return 'center';

  return 'left';
}

function formatAlignedGfmTable(
  headers: string[],
  rows: string[][],
  explicitAligns?: Array<'left' | 'center' | 'right' | null>,
): string[] {
  const colCount = Math.max(headers.length, ...rows.map((r) => r.length), 2);
  const normHeader = Array.from({ length: colCount }, (_, i) => (headers[i] ?? '').trim());
  const normRows = rows.map((r) => Array.from({ length: colCount }, (_, i) => (r[i] ?? '').trim()));

  const aligns: Array<'left' | 'center' | 'right'> = Array.from({ length: colCount }, (_, c) =>
    inferColumnAlignment(
      normHeader[c],
      normRows.map((r) => r[c]),
      explicitAligns?.[c],
    ),
  );

  const colWidths = Array.from({ length: colCount }, (_, c) => {
    const maxData = normRows.reduce((m, r) => Math.max(m, visualWidth(r[c])), 0);
    return Math.max(3, visualWidth(normHeader[c]), maxData);
  });

  const renderRow = (cells: string[]) =>
    `| ${cells.map((cell, c) => padCell(cell, colWidths[c], aligns[c])).join(' | ')} |`;

  const sepRow = `| ${aligns
    .map((a, c) => {
      const w = colWidths[c];
      if (a === 'center') return `:${'-'.repeat(Math.max(2, w - 2))}:`;
      if (a === 'right') return `${'-'.repeat(Math.max(2, w - 1))}:`;
      return `:${'-'.repeat(Math.max(2, w - 1))}`;
    })
    .join(' | ')} |`;

  return [renderRow(normHeader), sepRow, ...normRows.map(renderRow)];
}

/**
 * Aligns an existing GFM Markdown table block (lines containing `|` with a `| --- |` separator).
 */
export function alignExistingMarkdownTable(lines: string[]): string[] {
  if (lines.length < 2) return lines;
  if (!isGfmSeparatorRow(lines[1])) return lines;
  const headers = splitPipeRow(lines[0]);
  const explicitAligns = parseSeparatorAligns(lines[1]);
  const bodyRows = lines.slice(2).map((l) => splitPipeRow(l));
  return formatAlignedGfmTable(headers, bodyRows, explicitAligns);
}

/**
 * Detects a 2-line morphological slot template such as:
 *   (1) -3 -2 -1 0 ...
 *   directional negative modal (?) stem
 * or its Chinese counterpart:
 *   (1) -3　　-2　　-1　　0　...
 *   　趨向前綴　否定　情態（？）　詞幹
 */
function tryConvertSlotTemplate(
  lines: string[],
  idx: number,
): { consumed: number; out: string[] } | null {
  if (idx + 1 >= lines.length) return null;
  const l1 = lines[idx].trim();
  const l2 = lines[idx + 1].trim();
  if (!l1 || !l2) return null;

  // Match optional leading example number `(1)` followed by >=3 slot markers (-3 -2 -1 0 ...)
  const m = l1.match(/^(\(\d+[a-z]?\)\s+)?((?:[+-‑-]?\d+|\.{3}|…)(?:[\s\u3000]+(?:[+-‑-]?\d+|\.{3}|…)){2,})$/);
  if (!m) return null;

  const exPrefix = (m[1] || '').trim();
  const slotTokens = m[2]
    .split(/[\s\u3000]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (slotTokens.length < 3 || slotTokens.length > 10) return null;

  // Split second line into labels: prefer \t or \u3000 or 2+ spaces, else smart token grouping (keeping `modal (?)` together)
  let labels: string[] = [];
  if (/\t|\u3000|\s{2,}/.test(l2)) {
    labels = l2
      .split(/\t+|\u3000+|\s{2,}/)
      .map((s) => s.trim())
      .filter(Boolean);
  } else {
    // Keep parenthesized markers like `(?)` attached to preceding word
    const merged = l2.replace(/ +(\([^)]+\)|（[^）]+）)/g, '\u0000$1');
    labels = merged
      .split(/ +/)
      .map((s) => s.replace(/\u0000/g, ' ').trim())
      .filter(Boolean);
  }

  if (labels.length < 2 || labels.length > slotTokens.length + 1) return null;

  const hasTrailingEllipsis = slotTokens[slotTokens.length - 1] === '...' || slotTokens[slotTokens.length - 1] === '…';
  if (labels.length < slotTokens.length && hasTrailingEllipsis) {
    while (labels.length < slotTokens.length) labels.push('');
  }
  if (labels.length !== slotTokens.length) return null;

  const headers = exPrefix ? ['', ...slotTokens] : slotTokens;
  const row = exPrefix ? [exPrefix, ...labels] : labels;
  const aligns: Array<'left' | 'center' | 'right'> = headers.map(() => 'center');
  return {
    consumed: 2,
    out: formatAlignedGfmTable(headers, [row], aligns),
  };
}

function isInterlinearExampleBlock(lines: string[], idx: number): boolean {
  const cur = lines[idx]?.trim() || '';
  const next = lines[idx + 1]?.trim() || '';
  const next2 = lines[idx + 2]?.trim() || '';
  if (!cur) return false;
  if (EXAMPLE_NUM_RE.test(cur) && (ANCIENT_SCRIPT_LINE_RE.test(cur) || INTERLINEAR_IPA_RE.test(next))) {
    return true;
  }
  if (ANCIENT_SCRIPT_LINE_RE.test(cur) && INTERLINEAR_IPA_RE.test(next)) {
    return true;
  }
  if (INTERLINEAR_IPA_RE.test(cur) && (LEIPZIG_GLOSS_TAG_RE.test(next) || QUOTE_TRANSLATION_RE.test(next2))) {
    return true;
  }
  return false;
}

/**
 * Splits a multi-column raw table row (tab, ideographic-space, or 2+ ASCII spaces).
 */
function splitRawTableCells(line: string): string[] | null {
  if (!line || !line.trim()) return null;
  if (line.includes('\t')) {
    const parts = line.split(/\t+/).map((s) => s.trim());
    return parts.filter((s) => s.length > 0).length >= 2 ? parts : null;
  }
  // Ideographic space delimited (common in Chinese translations of academic tables, e.g. Slide 4)
  if (/\u3000/.test(line)) {
    const trimmedRight = line.replace(/[\s\u3000]+$/, '');
    const hasLeadingIndent = /^[\u3000\s]{2,}/.test(trimmedRight);
    const body = trimmedRight.replace(/^[\u3000\s]+/, '');
    const parts = body.split(/\u3000+|\s{2,}/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return hasLeadingIndent ? ['', ...parts] : parts;
    }
  }
  // Multi-space (2+ spaces) delimited
  if (/\S {2,}\S/.test(line)) {
    const hasLeadingIndent = /^ {2,}/.test(line);
    const parts = line.trim().split(/ {2,}/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return hasLeadingIndent ? ['', ...parts] : parts;
    }
  }
  return null;
}

/**
 * Parses a Tangut directional prefix / paradigm table whose PDF extraction broke into
 * single-space rows or dropped Roman numeral group labels (`I`, `II`, `III`) onto standalone lines.
 */
function tryConvertCaptionedPdfTable(
  lines: string[],
  idx: number,
): { consumed: number; out: string[] } | null {
  const captionLine = lines[idx]?.trim() || '';
  if (!TABLE_CAPTION_RE.test(captionLine)) return null;
  if (idx + 2 >= lines.length) return null;

  // Already a GFM table right below caption? Just bold caption and let GFM aligner handle the table
  if (lines[idx + 1].trim().startsWith('|') || (lines[idx + 2] && isGfmSeparatorRow(lines[idx + 2]))) {
    return null;
  }

  // Collect table lines until blank line, bullet, citation, or obvious prose sentence
  const blockLines: string[] = [];
  let j = idx + 1;
  while (j < lines.length) {
    const t = lines[j].trim();
    if (!t) break;
    if (UNICODE_BULLET_RE.test(t) || MARKDOWN_LIST_RE.test(t) || EXAMPLE_NUM_RE.test(t) || CITATION_START_RE.test(t)) {
      break;
    }
    blockLines.push(lines[j]);
    j += 1;
  }
  if (blockLines.length < 2) return null;

  // Case 1: Block lines split cleanly via tabs / \u3000 / 2+ spaces
  const rawSplitRows = blockLines.map((l) => splitRawTableCells(l));
  if (rawSplitRows.every((r) => r !== null)) {
    const validRows = rawSplitRows as string[][];
    const maxCols = Math.max(...validRows.map((r) => r.length));
    const minCols = Math.min(...validRows.map((r) => r.length));
    if (maxCols >= 2 && maxCols - minCols <= 1) {
      const normalizedRows = validRows.map((r) => (r.length < maxCols ? ['', ...r] : r));
      const cleanCaption = captionLine.replace(/^\*\*|\*\*$/g, '');
      return {
        consumed: 1 + blockLines.length,
        out: [`**${cleanCaption}**`, '', ...formatAlignedGfmTable(normalizedRows[0], normalizedRows.slice(1))],
      };
    }
  }

  // Case 2: PDF-extracted Tangut / linguistic 3- or 4-column table where merged series labels (`I`, `II`, `III`)
  // sit on standalone lines between data rows (e.g. Slide 4: `DiR1:PFV DiR2:OPT Direction` + `𗈪 ja⁰- 𗭊 ˑjij¹- upward` + `I`)
  const headerTokens = blockLines[0].trim().split(/\s+/);
  const hasGroupSeriesLines = blockLines.slice(1).some((l) => /^[IVX]{1,4}$/.test(l.trim()));
  if (headerTokens.length === 3 && hasGroupSeriesLines) {
    // Reconstruct [Series, Col1, Col2, Col3]
    const pendingRows: Array<{ series: string; c1: string; c2: string; c3: string }> = [];
    for (let k = 1; k < blockLines.length; k += 1) {
      const t = blockLines[k].trim();
      if (/^[IVX]{1,4}$/.test(t)) {
        // Attach Roman group numeral to previous row if it had no series yet
        if (pendingRows.length > 0 && !pendingRows[pendingRows.length - 1].series) {
          pendingRows[pendingRows.length - 1].series = t;
        }
        continue;
      }
      // Match optional leading Roman numeral + two (Tangut + IPA) pairs + trailing gloss/direction
      const rowM = t.match(
        /^(?:([IVX]{1,4})\s+)?([\u{17000}-\u{187FF}]\s+\S+)\s+([\u{17000}-\u{187FF}]\s+\S+)\s+(.+)$/u,
      );
      if (rowM) {
        pendingRows.push({
          series: rowM[1] || '',
          c1: rowM[2].trim(),
          c2: rowM[3].trim(),
          c3: rowM[4].trim(),
        });
      } else {
        // Fallback: abort Case 2 if unexpected row format
        return null;
      }
    }
    if (pendingRows.length >= 2) {
      const cleanCaption = captionLine.replace(/^\*\*|\*\*$/g, '');
      const headers = ['Series', ...headerTokens];
      const rows = pendingRows.map((r) => [r.series, r.c1, r.c2, r.c3]);
      return {
        consumed: 1 + blockLines.length,
        out: [
          `**${cleanCaption}**`,
          '',
          ...formatAlignedGfmTable(headers, rows, ['center', 'left', 'left', 'left']),
        ],
      };
    }
  }

  return null;
}

/**
 * Detects an uncaptioned block of >= 2 consecutive tab-separated rows or >= 3 consistent short multi-space rows
 * and converts it to a GFM table, while strictly rejecting interlinear IPA/gloss/transcription lines.
 */
function tryConvertUncaptionedRawTable(
  lines: string[],
  idx: number,
): { consumed: number; out: string[] } | null {
  if (isInterlinearExampleBlock(lines, idx)) return null;

  const isInterlinearLike = (raw: string): boolean => {
    const t = raw.trim();
    if (!t) return false;
    // Reject IPA/phonological transcription lines with tone superscripts or enclitic/gloss markers
    if (INTERLINEAR_IPA_RE.test(t) || LEIPZIG_GLOSS_TAG_RE.test(t)) return true;
    if (/(?:[¹²⁰³⁴⁵⁶⁷⁸⁹][^¹²⁰³⁴⁵⁶⁷⁸⁹]{0,20}){3,}/.test(t)) return true;
    if (/(?:=[A-Za-z¹²]+|\bPERF-|\bDEM=|\bCONJ\b|\bCAUS\b)/.test(t)) return true;
    return false;
  };

  if (isInterlinearLike(lines[idx])) return null;

  const firstCells = splitRawTableCells(lines[idx]);
  if (!firstCells || firstCells.length < 2) return null;

  // Reject lines with long prose/transcription cells in an uncaptioned table
  if (firstCells.some((c) => visualWidth(c) > 28)) return null;

  const usesTabs = lines[idx].includes('\t');
  const collected: string[][] = [firstCells];
  let j = idx + 1;
  while (j < lines.length) {
    if (isInterlinearExampleBlock(lines, j) || isInterlinearLike(lines[j])) break;
    const cells = splitRawTableCells(lines[j]);
    if (!cells) break;
    if (cells.some((c) => visualWidth(c) > 32)) break;
    if (Math.abs(cells.length - firstCells.length) > 1) break;
    collected.push(cells);
    j += 1;
  }

  // Require >= 2 rows for explicit tab-separated tables, >= 3 rows for uncaptioned multi-space grids
  if (usesTabs ? collected.length < 2 : collected.length < 3) return null;

  // Extra guardrail: reject if row 0 is Tangut/Tibetan script & row 1 is transcription
  const row0Text = lines[idx].trim();
  const row1Text = lines[idx + 1].trim();
  if (TANGUT_RE.test(row0Text) && INTERLINEAR_IPA_RE.test(row1Text)) return null;

  // Reject if all rows look like bullet items
  if (collected.every((r) => UNICODE_BULLET_RE.test(r[0]) || MARKDOWN_LIST_RE.test(r[0]))) {
    return null;
  }

  const maxCols = Math.max(...collected.map((r) => r.length));
  const normalized = collected.map((r) => {
    if (r.length === maxCols) return r;
    if (collected.some((other) => other[0] === '')) {
      return ['', ...r];
    }
    return [...r, ...Array(maxCols - r.length).fill('')];
  });

  return {
    consumed: collected.length,
    out: formatAlignedGfmTable(normalized[0], normalized.slice(1)),
  };
}

/**
 * Determines whether two consecutive non-table lines represent a mid-sentence PDF/PPT hard line wrap
 * that should be smoothly rejoined.
 */
function shouldJoinHardWrap(prev: string, next: string): boolean {
  const p = prev.trim();
  const n = next.trim();
  if (!p || !n) return false;

  // Never join headings, tables, blockquotes, horizontal rules, or fences
  if (/^(?:#{1,6}\s|\||>|```|[-*_]{3,}$)/.test(p)) return false;
  if (/^(?:#{1,6}\s|\||>|```|[-*_]{3,}$)/.test(n)) return false;

  // Never join when next line starts a new structural unit
  if (
    UNICODE_BULLET_RE.test(n) ||
    MARKDOWN_LIST_RE.test(n) ||
    EXAMPLE_NUM_RE.test(n) ||
    SUB_EXAMPLE_RE.test(n) ||
    TABLE_CAPTION_RE.test(n) ||
    CITATION_START_RE.test(n) ||
    BIB_ENTRY_RE.test(n)
  ) {
    return false;
  }

  // Never join interlinear linguistic lines (Tangut/Tibetan/Devanagari + IPA + Leipzig gloss + quoted translation)
  if (
    (ANCIENT_SCRIPT_LINE_RE.test(p) && INTERLINEAR_IPA_RE.test(n)) ||
    (INTERLINEAR_IPA_RE.test(p) && (LEIPZIG_GLOSS_TAG_RE.test(n) || QUOTE_TRANSLATION_RE.test(n))) ||
    (LEIPZIG_GLOSS_TAG_RE.test(p) && QUOTE_TRANSLATION_RE.test(n)) ||
    (EXAMPLE_NUM_RE.test(p) && (INTERLINEAR_IPA_RE.test(n) || ANCIENT_SCRIPT_LINE_RE.test(p)))
  ) {
    // Allow joining ONLY if `p` is a long prose quote starting with `(5) Tous les exemples...` (not a Tangut-only line)
    const isLongProseExample =
      EXAMPLE_NUM_RE.test(p) &&
      !INTERLINEAR_IPA_RE.test(n) &&
      !LEIPZIG_GLOSS_TAG_RE.test(n) &&
      !QUOTE_TRANSLATION_RE.test(n) &&
      visualWidth(p) >= 52 &&
      !/[.!?。！？:：”」』]$/.test(p);
    if (!isLongProseExample) return false;
  }

  // Never join short standalone lines (like slide title/subtitle/conference/author on cover slide or poetry stanzas)
  if (visualWidth(p) < 34) {
    // Exception: soft hyphenated word break or obvious comma/open-paren continuation in prose
    const isWordHyphenWrap = /[A-Za-zÀ-ÖØ-öø-ÿ]{2,}[-‐]$/.test(p) && /^[a-zà-öø-ÿ]{2,}/.test(n);
    const isClearMidClause = /[,;，、]$/.test(p) && !/^(?:19|20)\d{2}/.test(n);
    if (!isWordHyphenWrap && !isClearMidClause) return false;
  }

  // Never join if previous line ends with terminal punctuation
  if (/[.!?。！？:：]$/.test(p) && !/\b(?:cf|e\.g|i\.e|et al|pp|p|vol|no|ed|eds|vs|ca|St|Dr|Prof|Mr|Ms)\.$/i.test(p)) {
    return false;
  }
  // Never join if previous line ends with closing quote + citation `(Sanlüe)` / `（《類林》卷四）`
  if (/(?:[’'”」』]\s*(?:\([^)]+\)|（[^）]+）)?)$/.test(p) && QUOTE_TRANSLATION_RE.test(p)) {
    return false;
  }
  // Never join if next line starts with an email or URL on its own line
  if (/^(?:https?:\/\/|\S+@\S+\.\S+)$/.test(n)) return false;

  return true;
}

function joinWrappedLines(prev: string, next: string): string {
  const p = prev.trimEnd();
  const n = next.trimStart();

  // Rejoin hyphenated PDF line breaks like `philolo-\ngy` -> `philology`
  // (but preserve Tangut/linguistic morpheme hyphens like `rjɨr²-`, `wji¹-`, `DIR1-`)
  if (/[A-Za-zÀ-ÖØ-öø-ÿ]{2,}[-‐]$/.test(p) && /^[a-zà-öø-ÿ]{2,}/.test(n)) {
    const prevWord = p.match(/([^\s]+)[-‐]$/)?.[1] || '';
    const isLinguisticMorpheme = /[¹²⁰³⁴⁵⁶⁷⁸⁹ɨəɣŋɲ]|^[A-Z0-9:]+$/.test(prevWord);
    if (!isLinguisticMorpheme) {
      return p.slice(0, -1) + n;
    }
  }

  const lastChar = Array.from(p).pop() || '';
  const firstChar = Array.from(n)[0] || '';
  if (CJK_CHAR_RE.test(lastChar) && CJK_CHAR_RE.test(firstChar)) {
    return p + n;
  }
  return `${p} ${n}`;
}

function optimizePlainSegment(segment: string, isSlide = false): string {
  const rawLines = segment.replace(/\r\n/g, '\n').split('\n');

  // Step 1: Detect & align tables (existing GFM tables, slot templates, captioned & uncaptioned raw tables)
  const step1Blocks: Array<{ type: 'table' | 'line'; lines: string[] }> = [];
  let i = 0;
  while (i < rawLines.length) {
    const trimmed = rawLines[i].trim();

    // 1a. Existing GFM Markdown table
    if (trimmed.includes('|') && i + 1 < rawLines.length && isGfmSeparatorRow(rawLines[i + 1])) {
      const tblLines = [rawLines[i], rawLines[i + 1]];
      let j = i + 2;
      while (j < rawLines.length && rawLines[j].trim().includes('|')) {
        tblLines.push(rawLines[j]);
        j += 1;
      }
      step1Blocks.push({ type: 'table', lines: alignExistingMarkdownTable(tblLines) });
      i = j;
      continue;
    }

    // 1b. Morphological slot template `(1) -3 -2 -1 0 ...` / `directional negative modal (?) stem`
    const slotMatch = tryConvertSlotTemplate(rawLines, i);
    if (slotMatch) {
      step1Blocks.push({ type: 'table', lines: slotMatch.out });
      i += slotMatch.consumed;
      continue;
    }

    // 1c. Captioned raw table (`Table: ...` / `表：...`)
    const capMatch = tryConvertCaptionedPdfTable(rawLines, i);
    if (capMatch) {
      step1Blocks.push({ type: 'table', lines: capMatch.out });
      i += capMatch.consumed;
      continue;
    }

    // 1d. Uncaptioned multi-column tab / ideographic-space / multi-space table
    const rawTblMatch = tryConvertUncaptionedRawTable(rawLines, i);
    if (rawTblMatch) {
      step1Blocks.push({ type: 'table', lines: rawTblMatch.out });
      i += rawTblMatch.consumed;
      continue;
    }

    step1Blocks.push({ type: 'line', lines: [rawLines[i]] });
    i += 1;
  }

  // Step 2: Reflow messy PDF/PPT hard line breaks on non-table lines
  const outLines: string[] = [];
  let idx = 0;
  while (idx < step1Blocks.length) {
    const blk = step1Blocks[idx];
    if (blk.type === 'table') {
      if (outLines.length > 0 && outLines[outLines.length - 1].trim() !== '') {
        outLines.push('');
      }
      outLines.push(...blk.lines);
      if (idx + 1 < step1Blocks.length && step1Blocks[idx + 1].lines[0]?.trim() !== '') {
        outLines.push('');
      }
      idx += 1;
      continue;
    }

    // Collect contiguous non-table lines
    const proseLines: string[] = [];
    while (idx < step1Blocks.length && step1Blocks[idx].type === 'line') {
      proseLines.push(step1Blocks[idx].lines[0]);
      idx += 1;
    }

    // Reflow hard-wrapped lines inside this prose chunk
    const reflowed: string[] = [];
    for (const rawLine of proseLines) {
      const cleaned = rawLine.replace(/[ \t]+$/g, '');
      if (!cleaned.trim()) {
        if (reflowed.length > 0 && reflowed[reflowed.length - 1] !== '') {
          reflowed.push('');
        }
        continue;
      }

      if (reflowed.length > 0 && reflowed[reflowed.length - 1] !== '' && shouldJoinHardWrap(reflowed[reflowed.length - 1], cleaned)) {
        reflowed[reflowed.length - 1] = joinWrappedLines(reflowed[reflowed.length - 1], cleaned);
      } else {
        reflowed.push(cleaned);
      }
    }

    // Step 3: Normalize slide bullets, bibliography lists, numbered examples, and bottom citations
    const bibCount = reflowed.filter((l) => BIB_ENTRY_RE.test(l.trim())).length;
    const isBibBlock = bibCount >= 2 && bibCount / Math.max(1, reflowed.filter((l) => l.trim()).length) >= 0.5;

    const structured: string[] = [];
    for (let k = 0; k < reflowed.length; k += 1) {
      let line = reflowed[k];
      const trimmed = line.trim();
      if (!trimmed) {
        if (structured.length > 0 && structured[structured.length - 1] !== '') {
          structured.push('');
        }
        continue;
      }

      // Normalize Unicode bullets (`• Foo`) -> Markdown list (`- Foo`)
      if (UNICODE_BULLET_RE.test(line)) {
        line = line.replace(UNICODE_BULLET_RE, '- ');
        if (
          structured.length > 0 &&
          structured[structured.length - 1] !== '' &&
          !MARKDOWN_LIST_RE.test(structured[structured.length - 1])
        ) {
          structured.push('');
        }
        structured.push(line);
        continue;
      }

      // Format bibliography entries cleanly as Markdown list items
      if (isBibBlock && BIB_ENTRY_RE.test(trimmed)) {
        const cleanBib = trimmed.replace(/^[-*]\s+/, '');
        structured.push(`- ${cleanBib}`);
        continue;
      }

      // Add breathing room before numbered linguistic examples `(2) ...`, `(5) ...` when preceded by prose/bullet
      if (EXAMPLE_NUM_RE.test(trimmed)) {
        if (structured.length > 0 && structured[structured.length - 1] !== '') {
          structured.push('');
        }
        structured.push(trimmed);
        continue;
      }

      // Add breathing room before standalone bottom-of-slide citations (`Guillaume JACQUES 2014: ...`, `參考文獻：...`)
      if (CITATION_START_RE.test(trimmed) && !isBibBlock) {
        if (structured.length > 0 && structured[structured.length - 1] !== '') {
          structured.push('');
        }
        structured.push(trimmed);
        continue;
      }

      // In slides, separate indented/continuation sub-points after a bullet if they start a new sentence after terminal punct
      if (
        isSlide &&
        structured.length > 0 &&
        MARKDOWN_LIST_RE.test(structured[structured.length - 1]) &&
        !MARKDOWN_LIST_RE.test(trimmed) &&
        !SUB_EXAMPLE_RE.test(trimmed) &&
        !INTERLINEAR_IPA_RE.test(trimmed) &&
        !LEIPZIG_GLOSS_TAG_RE.test(trimmed) &&
        !QUOTE_TRANSLATION_RE.test(trimmed)
      ) {
        // Keep clean blank separation so non-bullet prose doesn't merge awkwardly into the previous bullet in Markdown
        structured.push('');
        structured.push(trimmed);
        continue;
      }

      structured.push(line);
    }

    outLines.push(...structured);
  }

  // Collapse 3+ consecutive blank lines into a single blank line
  return outLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Optimizes messy PDF/PPT layouts and auto-aligns Markdown or raw multi-column tables
 * while strictly preserving fenced code blocks (such as ```gloss) and philological scripts.
 */
export function optimizeAcademicLayout(
  rawText: string,
  options?: { isSlide?: boolean; kind?: ParagraphKind },
): string {
  if (!rawText || !rawText.trim()) return rawText;
  if (options?.kind === 'gloss' || options?.kind === 'heading') {
    return rawText;
  }

  const segments = rawText.split(/(```[\s\S]*?```)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg; // Never alter fenced code / ```gloss blocks
      return optimizePlainSegment(seg, Boolean(options?.isSlide));
    })
    .join('');
}

/**
 * Runs a safe, zero-token layout & table alignment pass across all paragraphs of a DocumentRecord.
 * Strictly preserves every paragraph ID, userNote, tags, bookmarked state, glossMarkdown, and footnotes.
 */
export function optimizeDocumentLayout(doc: DocumentRecord): {
  document: DocumentRecord;
  changedCount: number;
  tablesAligned: number;
  slidesFixed: number;
} {
  let changedCount = 0;
  let tablesAligned = 0;
  let slidesFixed = 0;

  const isSlideDoc = doc.paragraphs.some((p) => /\bSlide\s*\d+/i.test(p.pageRange || ''));

  const nextParagraphs: ParagraphItem[] = doc.paragraphs.map((p) => {
    const isSlide = isSlideDoc || /\bSlide\s*\d+/i.test(p.pageRange || '');
    let nextKind = p.kind;
    let nextHeadingLevel = p.headingLevel;

    // Fix misclassified slide headings that are actually numbered linguistic examples, e.g. "(14) 𗖏 ..."
    if (
      isSlide &&
      nextKind === 'heading' &&
      EXAMPLE_NUM_RE.test((p.source || '').trim())
    ) {
      nextKind = 'paragraph';
      nextHeadingLevel = undefined;
      slidesFixed += 1;
    }

    const nextSource =
      p.source && nextKind !== 'gloss' && nextKind !== 'heading'
        ? optimizeAcademicLayout(p.source, { isSlide, kind: nextKind })
        : p.source;
    const nextTranslation =
      p.translation && nextKind !== 'gloss' && nextKind !== 'heading'
        ? optimizeAcademicLayout(p.translation, { isSlide, kind: nextKind })
        : p.translation;

    const changed =
      nextKind !== p.kind ||
      nextSource !== p.source ||
      nextTranslation !== p.translation;

    if (changed) {
      changedCount += 1;
      if (
        (nextSource && /\|[\s:-]+\|/.test(nextSource)) ||
        (nextTranslation && /\|[\s:-]+\|/.test(nextTranslation))
      ) {
        tablesAligned += 1;
      }
      if (isSlide) {
        slidesFixed += 1;
      }
    }

    return {
      ...p,
      kind: nextKind,
      headingLevel: nextHeadingLevel,
      source: nextSource,
      translation: nextTranslation,
    };
  });

  return {
    document: {
      ...doc,
      paragraphs: nextParagraphs,
      updatedAt: changedCount > 0 ? new Date().toISOString() : doc.updatedAt,
    },
    changedCount,
    tablesAligned,
    slidesFixed,
  };
}
