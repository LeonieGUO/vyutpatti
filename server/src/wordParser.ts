import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import mammoth from 'mammoth';
import { isChineseText, splitMarkdownBlocks } from './bilingualParser.js';
import { htmlToAcademicMarkdown } from './dwBlogsService.js';
import { execNeedsShell, findExecutable } from './platformUtils.js';

const CIRCLED_NUM_MAP: Record<string, string> = {
  '①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5',
  '⑥': '6', '⑦': '7', '⑧': '8', '⑨': '9', '⑩': '10',
  '⑪': '11', '⑫': '12', '⑬': '13', '⑭': '14', '⑮': '15',
  '⑯': '16', '⑰': '17', '⑱': '18', '⑲': '19', '⑳': '20',
};

const UNICODE_SUPER_DIGITS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

function toUnicodeSuperscript(digits: string): string {
  return Array.from(digits)
    .map((c) => UNICODE_SUPER_DIGITS[c] || c)
    .join('');
}

/**
 * Zero-dependency ZIP entry extractor using Node's built-in zlib.
 * Reads UTF-8 XML files directly from OOXML .docx archives (document.xml, footnotes.xml, endnotes.xml).
 */
function readZipXmlEntries(buffer: Buffer, targetNames: string[]): Map<string, string> {
  const result = new Map<string, string>();
  const wanted = new Set(targetNames);

  // Locate End of Central Directory record (signature 0x06054b50) scanning backwards
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) return result;

  const centralDirCount = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);

  let pos = centralDirOffset;
  for (let idx = 0; idx < centralDirCount; idx++) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(pos + 10);
    const compressedSize = buffer.readUInt32LE(pos + 20);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localHeaderOffset = buffer.readUInt32LE(pos + 42);

    const entryName = buffer.toString('utf-8', pos + 46, pos + 46 + nameLen);
    pos += 46 + nameLen + extraLen + commentLen;

    if (!wanted.has(entryName)) continue;
    if (localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawSlice = buffer.subarray(dataStart, dataStart + compressedSize);

    try {
      const uncompressed =
        method === 0
          ? rawSlice
          : method === 8
            ? zlib.inflateRawSync(rawSlice)
            : null;
      if (uncompressed) {
        result.set(entryName, uncompressed.toString('utf-8'));
      }
    } catch {
      // skip corrupted entry
    }
  }

  return result;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

interface RawWordNote {
  rawId: string;
  type: 'footnote' | 'endnote';
  text: string;
}

interface OrderedWordNote {
  rawId: string;
  displayNum: string;
  type: 'footnote' | 'endnote';
  text: string;
  pageLabel?: string;
}

function isRunPropEnabled(rPr: string, tag: 'i' | 'b'): boolean {
  const re = new RegExp(`<w:${tag}(?:\\s+([^>]*))?\\/?>`, 'i');
  const m = rPr.match(re);
  if (!m) return false;
  const attrs = m[1] || '';
  if (/w:val="(?:0|false|off|none)"/i.test(attrs)) return false;
  return true;
}

function isRunSuperscript(rPr: string): boolean {
  return /<w:vertAlign\b[^>]*w:val="superscript"/i.test(rPr);
}

function extractSuperscriptNum(rawText: string): string | null {
  const t = rawText.trim();
  if (!t) return null;
  if (CIRCLED_NUM_MAP[t]) return CIRCLED_NUM_MAP[t];
  const m = t.match(/^(?:\[|（|\()?(\d{1,3})(?:\]|）|\))?$/);
  return m ? m[1] : null;
}

/**
 * Renders run-level XML (<w:r>) inside a footnote/endnote paragraph while preserving
 * italics/bold (crucial for Sanskrit/Tibetan book titles & HMST!) and skipping <w:footnoteRef/>.
 */
function renderNoteParagraphXml(pXml: string): string {
  const runRe = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/gi;
  const segments: Array<{ text: string; italic: boolean; bold: boolean }> = [];
  let rm: RegExpExecArray | null;

  while ((rm = runRe.exec(pXml)) !== null) {
    const runXml = rm[1];
    // Skip Word's auto-inserted footnote/endnote number ref inside the note body
    if (/<w:(?:footnoteRef|endnoteRef)\b/i.test(runXml)) continue;

    const rPrMatch = runXml.match(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/i);
    const rPr = rPrMatch ? rPrMatch[1] : '';
    const italic = isRunPropEnabled(rPr, 'i');
    const bold = isRunPropEnabled(rPr, 'b');

    const tokenRe = /<w:br\b[^>]*\/?>|<w:tab\b[^>]*\/?>|<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/gi;
    let txt = '';
    let tm: RegExpExecArray | null;
    while ((tm = tokenRe.exec(runXml)) !== null) {
      if (/^<w:br/i.test(tm[0])) txt += '\n';
      else if (/^<w:tab/i.test(tm[0])) txt += ' ';
      else if (tm[1] !== undefined) txt += decodeXmlEntities(tm[1]);
    }
    if (!txt) continue;

    const prev = segments[segments.length - 1];
    if (prev && prev.italic === italic && prev.bold === bold) {
      prev.text += txt;
    } else {
      segments.push({ text: txt, italic, bold });
    }
  }

  return segments
    .map((seg) => {
      if (!seg.text.trim()) return seg.text;
      const lead = seg.text.match(/^\s*/)?.[0] || '';
      const trail = seg.text.match(/\s*$/)?.[0] || '';
      const core = seg.text.trim();
      if (seg.bold && seg.italic) return `${lead}***${core}***${trail}`;
      if (seg.bold) return `${lead}**${core}**${trail}`;
      if (seg.italic) return `${lead}*${core}*${trail}`;
      return seg.text;
    })
    .join('')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Extracts raw footnote/endnote bodies indexed by XML w:id (NOT assigning sequential numbers yet —
 * sequential numbering MUST follow exact appearance order in word/document.xml!).
 */
function extractRawWordNotesXml(
  xml: string | undefined,
  type: 'footnote' | 'endnote',
): { byRawId: Map<string, RawWordNote>; xmlOrder: RawWordNote[] } {
  const byRawId = new Map<string, RawWordNote>();
  const xmlOrder: RawWordNote[] = [];
  if (!xml) return { byRawId, xmlOrder };

  const cleanXml = xml.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/gi, '');
  const tag = type === 'footnote' ? 'w:footnote' : 'w:endnote';
  const noteRe = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  let m: RegExpExecArray | null;

  while ((m = noteRe.exec(cleanXml)) !== null) {
    const attrs = m[1];
    const body = m[2];
    const idMatch = attrs.match(/w:id="([^"]+)"/i);
    if (!idMatch) continue;
    const rawId = idMatch[1];

    // Skip Word's internal separator / continuationSeparator items (usually id -1 or 0)
    if (
      /w:type="(?:separator|continuationSeparator|continuationNotice)"/i.test(attrs) ||
      Number(rawId) <= 0
    ) {
      continue;
    }

    const paraMatches = body.match(/<w:p\b[\s\S]*?<\/w:p>/gi) || [];
    const textChunks: string[] = [];
    for (const pXml of paraMatches) {
      const rendered = renderNoteParagraphXml(pXml);
      if (rendered) textChunks.push(rendered);
    }

    // Strip redundant leading footnote number if Word/WPS duplicated it right after <w:footnoteRef/>
    const noteText = textChunks
      .join('\n')
      .replace(/^(?:\[\d+\]|\(\d+\)|（\d+）|[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳])\s+/, '')
      .trim();
    if (!noteText) continue;

    const entry: RawWordNote = { rawId, type, text: noteText };
    byRawId.set(rawId, entry);
    xmlOrder.push(entry);
  }

  return { byRawId, xmlOrder };
}

/**
 * Extracts text from a single <w:p> XML fragment while:
 *  - Assigning sequential visible numbers (1, 2, 3... / e1, e2, e3...) in exact body-appearance order!
 *  - Preserving inline italics (*...*) and bold (**...**)
 *  - Detecting manual superscript numeric references (`{{SUP:N}}`) for post-pass reconciliation
 *  - Detecting page breaks (<w:lastRenderedPageBreak/>, <w:br w:type="page"/>, <w:pageBreakBefore/>)
 */
function parseWordParagraphXml(
  pXml: string,
  allocFootnoteNum: (rawId: string) => string,
  allocEndnoteNum: (rawId: string) => string,
): {
  text: string;
  headingLevel?: number;
  pageBreakBefore: boolean;
  midPageBreaks: number;
  citedFootnotes: string[];
  citedEndnotes: string[];
} {
  let headingLevel: number | undefined;
  const styleMatch = pXml.match(/<w:pStyle[^>]*w:val="([^"]+)"/i);
  if (styleMatch) {
    const val = styleMatch[1];
    const hMatch = val.match(/(?:Heading|Title|標題|标题)\s*(\d)?/i);
    if (hMatch) {
      headingLevel = hMatch[1] ? Math.min(Math.max(parseInt(hMatch[1], 10), 1), 6) : 1;
    }
  }

  const pageBreakBefore = /<w:pageBreakBefore(?:\s+w:val="(?:1|true|on)")?\s*\/?>/i.test(pXml);
  let midPageBreaks = 0;
  const citedFootnotes: string[] = [];
  const citedEndnotes: string[] = [];

  // Process run-by-run (<w:r>) so we capture rPr formatting (italic/bold/superscript) accurately!
  const runRe = /<w:r\b[^>]*>([\s\S]*?)<\/w:r>/gi;
  const segments: Array<{
    kind: 'text' | 'raw';
    text: string;
    italic?: boolean;
    bold?: boolean;
  }> = [];

  let seenText = false;
  let pageBreakAtStart = pageBreakBefore;
  let rm: RegExpExecArray | null;

  while ((rm = runRe.exec(pXml)) !== null) {
    const runXml = rm[1];
    const rPrMatch = runXml.match(/<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>/i);
    const rPr = rPrMatch ? rPrMatch[1] : '';
    const italic = isRunPropEnabled(rPr, 'i');
    const bold = isRunPropEnabled(rPr, 'b');
    const superscript = isRunSuperscript(rPr);

    const tokenRe =
      /<w:lastRenderedPageBreak\b[^>]*\/?>|<w:br\b[^>]*\/?>|<w:tab\b[^>]*\/?>|<w:footnoteReference\b[^>]*w:id="([^"]+)"[^>]*\/?>|<w:endnoteReference\b[^>]*w:id="([^"]+)"[^>]*\/?>|<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/gi;

    let runTextBuf = '';
    let tm: RegExpExecArray | null;

    const flushRunText = () => {
      if (!runTextBuf) return;
      if (superscript) {
        const supNum = extractSuperscriptNum(runTextBuf);
        if (supNum) {
          segments.push({ kind: 'raw', text: `{{SUP:${supNum}}}` });
          seenText = true;
          runTextBuf = '';
          return;
        }
      }
      if (runTextBuf.trim()) seenText = true;
      const prev = segments[segments.length - 1];
      if (
        prev &&
        prev.kind === 'text' &&
        prev.italic === italic &&
        prev.bold === bold
      ) {
        prev.text += runTextBuf;
      } else {
        segments.push({ kind: 'text', text: runTextBuf, italic, bold });
      }
      runTextBuf = '';
    };

    while ((tm = tokenRe.exec(runXml)) !== null) {
      const full = tm[0];
      if (/^<w:lastRenderedPageBreak/i.test(full)) {
        flushRunText();
        if (!seenText) pageBreakAtStart = true;
        else midPageBreaks += 1;
      } else if (/^<w:br/i.test(full)) {
        if (/w:type="page"/i.test(full)) {
          flushRunText();
          if (!seenText) pageBreakAtStart = true;
          else midPageBreaks += 1;
        } else {
          runTextBuf += '\n';
        }
      } else if (/^<w:tab/i.test(full)) {
        runTextBuf += ' ';
      } else if (tm[1]) {
        flushRunText();
        const displayNum = allocFootnoteNum(tm[1]);
        segments.push({ kind: 'raw', text: `[^${displayNum}]` });
        citedFootnotes.push(displayNum);
        seenText = true;
      } else if (tm[2]) {
        flushRunText();
        const displayNum = allocEndnoteNum(tm[2]);
        segments.push({ kind: 'raw', text: `[^${displayNum}]` });
        citedEndnotes.push(displayNum);
        seenText = true;
      } else if (tm[3] !== undefined) {
        runTextBuf += decodeXmlEntities(tm[3]);
      }
    }
    flushRunText();
  }

  const text = segments
    .map((seg) => {
      if (seg.kind === 'raw') return seg.text;
      if (!seg.text.trim()) return seg.text;
      // Don't wrap heading text in redundant bold markers
      const useBold = Boolean(seg.bold && !headingLevel);
      const useItalic = Boolean(seg.italic);
      if (!useBold && !useItalic) return seg.text;
      const lead = seg.text.match(/^\s*/)?.[0] || '';
      const trail = seg.text.match(/\s*$/)?.[0] || '';
      const core = seg.text.trim();
      if (useBold && useItalic) return `${lead}***${core}***${trail}`;
      if (useBold) return `${lead}**${core}**${trail}`;
      return `${lead}*${core}*${trail}`;
    })
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    text,
    headingLevel,
    pageBreakBefore: pageBreakAtStart,
    midPageBreaks,
    citedFootnotes,
    citedEndnotes,
  };
}

interface BodyBlock {
  text: string;
  headingLevel?: number;
  pageLabel: string;
}

const NOTES_SECTION_HEADING_RE =
  /^(?:註釋|注释|腳註|脚注|尾注|尾註|附註|附注|註解|注解|Footnotes?|Endnotes?|Notes?)\s*$/i;
const ENDNOTES_SECTION_HEADING_RE = /^(?:尾注|尾註|Endnotes?)\s*$/i;

/**
 * Reconciles manual/plain-text footnotes & endnotes (common in WPS, Chinese theses, and Pandoc Word files)
 * where superscript numbers `{{SUP:N}}`, `[N]`, or `①`–`⑳` in the body correspond to numbered note definitions
 * at the bottom of the document (or under a 註釋/尾注/Footnotes/Endnotes heading).
 */
function reconcileManualWordNotes(
  bodyBlocks: BodyBlock[],
  existingFootnoteCount: number,
  existingEndnoteCount: number,
): { blocks: BodyBlock[]; manualNotes: OrderedWordNote[] } {
  // Collect candidate manual note definitions (only if native XML notes weren't already covering them)
  const manualNotes: OrderedWordNote[] = [];
  const noteBlockIndices = new Set<number>();

  // 1. Check if there is an explicit Notes / Footnotes / Endnotes section heading near the tail
  let notesSectionStart = -1;
  let notesSectionIsEndnote = false;
  for (let i = Math.floor(bodyBlocks.length * 0.45); i < bodyBlocks.length; i++) {
    const plain = bodyBlocks[i].text.replace(/^#{1,6}\s+|\*\*/g, '').trim();
    if (NOTES_SECTION_HEADING_RE.test(plain)) {
      notesSectionStart = i;
      notesSectionIsEndnote = ENDNOTES_SECTION_HEADING_RE.test(plain);
      break;
    }
  }

  // Collect all `{{SUP:N}}` and circled/bracketed numbers referenced in the main body
  const scanEnd = notesSectionStart >= 0 ? notesSectionStart : bodyBlocks.length;
  const bodySupNums = new Set<string>();
  for (let i = 0; i < scanEnd; i++) {
    const t = bodyBlocks[i].text;
    for (const m of t.matchAll(/\{\{SUP:(\d{1,3})\}\}/g)) bodySupNums.add(m[1]);
    for (const m of t.matchAll(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g)) {
      const n = CIRCLED_NUM_MAP[m[0]];
      if (n) bodySupNums.add(n);
    }
    for (const m of t.matchAll(/(?<!\[)\[(\d{1,3})\](?![(:])/g)) bodySupNums.add(m[1]);
  }

  const parseLeadingManualNote = (
    raw: string,
    inExplicitNotesSection: boolean,
  ): { num: string; body: string } | null => {
    const trimmed = raw.trim();
    // [1] ..., ① ..., 註1：..., ^1 ..., (1) ...
    const explicitLead = trimmed.match(
      /^(?:\[(\d{1,3})\]|([①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳])|(?:註|注|Note|Fn\.?)\s*(\d{1,3})[:.：]?|\^(\d{1,3}))\s*([\s\S]+)$/i,
    );
    if (explicitLead) {
      const num =
        explicitLead[1] ||
        (explicitLead[2] ? CIRCLED_NUM_MAP[explicitLead[2]] : '') ||
        explicitLead[3] ||
        explicitLead[4];
      const body = explicitLead[5]?.trim();
      if (num && body) return { num, body };
    }
    // `1. ...` or `1 ...` ONLY inside an explicit Notes/Endnotes section (to avoid hijacking normal numbered lists!)
    if (inExplicitNotesSection) {
      const numLead = trimmed.match(/^(\d{1,3})[.)、:：\s]\s*([\s\S]+)$/);
      if (numLead && numLead[2].trim()) {
        return { num: numLead[1], body: numLead[2].trim() };
      }
    }
    return null;
  };

  if (existingFootnoteCount === 0 && existingEndnoteCount === 0 && bodySupNums.size > 0) {
    const seenNums = new Set<string>();
    const startIdx = notesSectionStart >= 0 ? notesSectionStart + 1 : 0;

    for (let i = startIdx; i < bodyBlocks.length; i++) {
      const parsed = parseLeadingManualNote(bodyBlocks[i].text, notesSectionStart >= 0);
      if (!parsed) continue;
      if (!bodySupNums.has(parsed.num) || seenNums.has(parsed.num)) continue;

      seenNums.add(parsed.num);
      noteBlockIndices.add(i);
      const isEndnote = notesSectionIsEndnote;
      manualNotes.push({
        rawId: `manual-${parsed.num}`,
        displayNum: isEndnote ? `e${parsed.num}` : parsed.num,
        type: isEndnote ? 'endnote' : 'footnote',
        text: parsed.body,
      });
    }

    // If we extracted all notes under the explicit Notes heading, also drop the now-redundant heading
    if (notesSectionStart >= 0 && manualNotes.length > 0) {
      noteBlockIndices.add(notesSectionStart);
    }
  }

  const matchedNumToDisplay = new Map<string, string>();
  const noteByDisplay = new Map<string, OrderedWordNote>();
  for (const n of manualNotes) {
    const plainNum = n.displayNum.replace(/^e/i, '');
    matchedNumToDisplay.set(plainNum, n.displayNum);
    noteByDisplay.set(n.displayNum, n);
  }

  const cleanedBlocks: BodyBlock[] = [];
  for (let i = 0; i < bodyBlocks.length; i++) {
    if (noteBlockIndices.has(i)) continue;
    let text = bodyBlocks[i].text;

    if (matchedNumToDisplay.size > 0) {
      // Replace matched {{SUP:N}}, [N], and ①–⑳ with canonical [^displayNum]
      text = text.replace(/\{\{SUP:(\d{1,3})\}\}/g, (_m, num: string) => {
        const disp = matchedNumToDisplay.get(num);
        if (disp) {
          const note = noteByDisplay.get(disp);
          if (note && !note.pageLabel) note.pageLabel = bodyBlocks[i].pageLabel;
          return `[^${disp}]`;
        }
        return toUnicodeSuperscript(num);
      });
      text = text.replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, (ch) => {
        const num = CIRCLED_NUM_MAP[ch];
        const disp = num ? matchedNumToDisplay.get(num) : undefined;
        if (disp) {
          const note = noteByDisplay.get(disp);
          if (note && !note.pageLabel) note.pageLabel = bodyBlocks[i].pageLabel;
          return `[^${disp}]`;
        }
        return ch;
      });
      text = text.replace(/(?<!\[)\[(\d{1,3})\](?![(:])/g, (m, num: string) => {
        const disp = matchedNumToDisplay.get(num);
        if (disp) {
          const note = noteByDisplay.get(disp);
          if (note && !note.pageLabel) note.pageLabel = bodyBlocks[i].pageLabel;
          return `[^${disp}]`;
        }
        return m;
      });
    } else {
      // Restore unmatched {{SUP:N}} back to crisp Unicode superscript digits (e.g. 10², x¹)
      text = text.replace(/\{\{SUP:(\d{1,3})\}\}/g, (_m, num: string) =>
        toUnicodeSuperscript(num),
      );
    }

    cleanedBlocks.push({ ...bodyBlocks[i], text });
  }

  return { blocks: cleanedBlocks, manualNotes };
}

/**
 * Extracts rich academic Markdown directly from OOXML .docx, preserving:
 *  - Exact Word page numbers (via <w:lastRenderedPageBreak/> / <w:br w:type="page"/>, with clean estimate fallback)
 *  - Exact Microsoft Word visible footnote & endnote numbering (1, 2, 3... / e1, e2, e3...) in body-appearance order
 *  - Inline italics & bold formatting (crucial for Sanskrit/Tibetan titles & HMST!)
 *  - Manual/WPS superscript footnotes & endnotes auto-linked to `[^N]` / `[^eN]`
 *  - Full footnote & endnote texts tagged with their originating page!
 */
export function extractDocxOoxmlToMarkdown(buffer: Buffer): {
  markdown: string;
  totalPages: number;
  hasExactPageBreaks: boolean;
  footnoteCount: number;
  endnoteCount: number;
} | null {
  const entries = readZipXmlEntries(buffer, [
    'word/document.xml',
    'word/footnotes.xml',
    'word/endnotes.xml',
  ]);
  const rawDocXml = entries.get('word/document.xml');
  if (!rawDocXml) return null;

  // Strip <mc:Fallback> to avoid duplicating paragraphs inside Word shapes/textboxes
  const docXml = rawDocXml.replace(/<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/gi, '');

  const rawFootnotes = extractRawWordNotesXml(entries.get('word/footnotes.xml'), 'footnote');
  const rawEndnotes = extractRawWordNotesXml(entries.get('word/endnotes.xml'), 'endnote');

  // Dynamic body-order numbering maps so Vyutpatti's numbers ALWAYS match Microsoft Word's visible numbers!
  const fnRawToDisplay = new Map<string, string>();
  const enRawToDisplay = new Map<string, string>();
  const orderedFootnotes: OrderedWordNote[] = [];
  const orderedEndnotes: OrderedWordNote[] = [];
  const fnByDisplay = new Map<string, OrderedWordNote>();
  const enByDisplay = new Map<string, OrderedWordNote>();

  let fnSeq = 1;
  const allocFootnoteNum = (rawId: string): string => {
    const existing = fnRawToDisplay.get(rawId);
    if (existing) return existing;
    const disp = String(fnSeq++);
    fnRawToDisplay.set(rawId, disp);
    const raw = rawFootnotes.byRawId.get(rawId);
    if (raw) {
      const note: OrderedWordNote = { rawId, displayNum: disp, type: 'footnote', text: raw.text };
      orderedFootnotes.push(note);
      fnByDisplay.set(disp, note);
    }
    return disp;
  };

  let enSeq = 1;
  const allocEndnoteNum = (rawId: string): string => {
    const existing = enRawToDisplay.get(rawId);
    if (existing) return existing;
    const disp = `e${enSeq++}`;
    enRawToDisplay.set(rawId, disp);
    const raw = rawEndnotes.byRawId.get(rawId);
    if (raw) {
      const note: OrderedWordNote = { rawId, displayNum: disp, type: 'endnote', text: raw.text };
      orderedEndnotes.push(note);
      enByDisplay.set(disp, note);
    }
    return disp;
  };

  const hasExactPageBreaks =
    /<w:lastRenderedPageBreak\b|<w:br\b[^>]*w:type="page"|<w:pageBreakBefore\b/i.test(docXml);

  const bodyMatch = docXml.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/i);
  const bodyXml = bodyMatch ? bodyMatch[1] : docXml;
  const paraXmls = bodyXml.match(/<w:p\b[\s\S]*?<\/w:p>/gi) || [];

  let currentPage = 1;
  let charsOnEstimatedPage = 0;
  const ESTIMATED_CHARS_PER_PAGE = 2100;

  const formatPageLabel = (pageNum: number, endPageNum?: number): string => {
    const prefix = hasExactPageBreaks ? '第' : '約第';
    if (endPageNum && endPageNum > pageNum) {
      return `${prefix} ${pageNum}–${endPageNum} 頁`;
    }
    return `${prefix} ${pageNum} 頁`;
  };

  const bodyBlocks: BodyBlock[] = [];

  for (const pXml of paraXmls) {
    const parsed = parseWordParagraphXml(pXml, allocFootnoteNum, allocEndnoteNum);

    if (hasExactPageBreaks && parsed.pageBreakBefore) {
      currentPage += 1;
    }

    if (!parsed.text) {
      if (hasExactPageBreaks && parsed.midPageBreaks > 0) {
        currentPage += parsed.midPageBreaks;
      }
      continue;
    }

    if (!hasExactPageBreaks && charsOnEstimatedPage >= ESTIMATED_CHARS_PER_PAGE) {
      currentPage += 1;
      charsOnEstimatedPage = 0;
    }

    const startPage = currentPage;
    if (hasExactPageBreaks && parsed.midPageBreaks > 0) {
      currentPage += parsed.midPageBreaks;
    }
    const endPage = currentPage;

    const pageLabel = formatPageLabel(startPage, endPage > startPage ? endPage : undefined);

    // Record originating page for cited native footnotes/endnotes
    for (const fnId of parsed.citedFootnotes) {
      const fn = fnByDisplay.get(fnId);
      if (fn && !fn.pageLabel) fn.pageLabel = formatPageLabel(startPage);
    }
    for (const enId of parsed.citedEndnotes) {
      const en = enByDisplay.get(enId);
      if (en && !en.pageLabel) en.pageLabel = formatPageLabel(startPage);
    }

    bodyBlocks.push({
      text: parsed.text,
      headingLevel: parsed.headingLevel,
      pageLabel,
    });

    if (!hasExactPageBreaks) {
      charsOnEstimatedPage += parsed.text.length + 80;
    }
  }

  // Append any unreferenced footnotes/endnotes present in footnotes.xml/endnotes.xml so nothing is ever lost
  for (const raw of rawFootnotes.xmlOrder) {
    if (!fnRawToDisplay.has(raw.rawId)) {
      allocFootnoteNum(raw.rawId);
    }
  }
  for (const raw of rawEndnotes.xmlOrder) {
    if (!enRawToDisplay.has(raw.rawId)) {
      allocEndnoteNum(raw.rawId);
    }
  }

  // Reconcile manual/WPS superscript footnotes & endnotes (when native XML notes aren't used)
  const reconciled = reconcileManualWordNotes(
    bodyBlocks,
    orderedFootnotes.length,
    orderedEndnotes.length,
  );

  const allFootnotes = [
    ...orderedFootnotes,
    ...reconciled.manualNotes.filter((n) => n.type === 'footnote'),
  ];
  const allEndnotes = [
    ...orderedEndnotes,
    ...reconciled.manualNotes.filter((n) => n.type === 'endnote'),
  ];

  const outBlocks: string[] = [];
  let lastEmittedPageLabel = '';

  for (const blk of reconciled.blocks) {
    if (blk.pageLabel !== lastEmittedPageLabel) {
      outBlocks.push(`<!--PAGE:${blk.pageLabel}-->`);
      lastEmittedPageLabel = blk.pageLabel;
    }
    if (blk.headingLevel) {
      outBlocks.push(`${'#'.repeat(blk.headingLevel)} ${blk.text}`);
    } else {
      outBlocks.push(blk.text);
    }
  }

  // Emit all footnotes & endnotes with explicit page markers so both direct import & Gemini translation sync 100%
  for (const fn of allFootnotes) {
    if (fn.pageLabel && fn.pageLabel !== lastEmittedPageLabel) {
      outBlocks.push(`<!--PAGE:${fn.pageLabel}-->`);
      lastEmittedPageLabel = fn.pageLabel;
    }
    outBlocks.push(`[^${fn.displayNum}]: ${fn.text.replace(/\n+/g, ' ')}`);
  }

  for (const en of allEndnotes) {
    if (en.pageLabel && en.pageLabel !== lastEmittedPageLabel) {
      outBlocks.push(`<!--PAGE:${en.pageLabel}-->`);
      lastEmittedPageLabel = en.pageLabel;
    }
    outBlocks.push(`[^${en.displayNum}]: ${en.text.replace(/\n+/g, ' ')}`);
  }

  const markdown = outBlocks.join('\n\n').trim();
  if (!markdown) return null;

  return {
    markdown,
    totalPages: currentPage,
    hasExactPageBreaks,
    footnoteCount: allFootnotes.length,
    endnoteCount: allEndnotes.length,
  };
}

/**
 * Injects estimated page markers into fallback Markdown (e.g. legacy .doc converted via textutil).
 */
function injectEstimatedPageMarkers(rawMarkdown: string): string {
  const blocks = splitMarkdownBlocks(rawMarkdown);
  if (blocks.length === 0) return rawMarkdown;
  const out: string[] = [];
  let page = 1;
  let chars = 0;
  let emittedPage = 0;

  for (const b of blocks) {
    if (chars >= 2100) {
      page += 1;
      chars = 0;
    }
    if (page !== emittedPage) {
      out.push(`<!--PAGE:約第 ${page} 頁-->`);
      emittedPage = page;
    }
    out.push(b);
    chars += b.length + 80;
  }
  return out.join('\n\n');
}

function convertLegacyDocWithTextutil(buffer: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti_doc_'));
    const tmpFile = path.join(tmpDir, 'input.doc');
    fs.writeFileSync(tmpFile, buffer);

    const cleanup = () => {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    };

    if (process.platform === 'darwin' && fs.existsSync('/usr/bin/textutil')) {
      execFile(
        '/usr/bin/textutil',
        ['-convert', 'html', '-stdout', tmpFile],
        { maxBuffer: 25 * 1024 * 1024 },
        (err, stdout) => {
          cleanup();
          if (err) {
            reject(
              new Error(
                '舊版 .doc 解析失敗（建議在 Word 中另存為 .docx 後再拖拽匯入）。',
              ),
            );
          } else {
            resolve(stdout);
          }
        },
      );
      return;
    }

    // Cross-platform fallback on Windows / Linux: use LibreOffice soffice if installed
    const sofficeBin = findExecutable(
      ['soffice', 'libreoffice'],
      process.platform === 'win32'
        ? [
            'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
            'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
          ]
        : ['/usr/bin/soffice', '/usr/bin/libreoffice'],
    );
    if (!sofficeBin) {
      cleanup();
      reject(
        new Error(
          '舊版 Word 97–2003 (.doc) 在 Windows/Linux 需先安裝 LibreOffice，或請直接在 Word 中另存為 .docx 後再匯入（.docx 原生跨平台支援）。',
        ),
      );
      return;
    }

    execFile(
      sofficeBin,
      ['--headless', '--convert-to', 'html', '--outdir', tmpDir, tmpFile],
      { maxBuffer: 25 * 1024 * 1024, timeout: 45_000, shell: execNeedsShell(sofficeBin) },
      (err) => {
        try {
          const outHtml = path.join(tmpDir, 'input.html');
          if (!err && fs.existsSync(outHtml)) {
            const html = fs.readFileSync(outHtml, 'utf-8');
            cleanup();
            resolve(html);
            return;
          }
        } catch {
          // fall through to error
        }
        cleanup();
        reject(
          new Error(
            '舊版 .doc 解析失敗（建議在 Word 中另存為 .docx 後再拖拽匯入）。',
          ),
        );
      },
    );
  });
}

export async function extractWordToAcademicMarkdown(
  buffer: Buffer,
  filename: string,
): Promise<{
  markdown: string;
  isLikelyBilingual: boolean;
  footnoteCount?: number;
  endnoteCount?: number;
  totalPages?: number;
}> {
  const lower = filename.toLowerCase();
  let markdown: string;
  let footnoteCount: number | undefined;
  let endnoteCount: number | undefined;
  let totalPages: number | undefined;

  if (lower.endsWith('.docx')) {
    const ooxml = extractDocxOoxmlToMarkdown(buffer);
    if (ooxml && ooxml.markdown.length >= 20) {
      markdown = ooxml.markdown;
      footnoteCount = ooxml.footnoteCount;
      endnoteCount = ooxml.endnoteCount;
      totalPages = ooxml.totalPages;
    } else {
      const result = await mammoth.convertToHtml({ buffer });
      markdown = injectEstimatedPageMarkers(htmlToAcademicMarkdown(result.value || ''));
    }
  } else if (lower.endsWith('.doc')) {
    const html = await convertLegacyDocWithTextutil(buffer);
    markdown = injectEstimatedPageMarkers(htmlToAcademicMarkdown(html));
  } else {
    throw new Error('僅支援 Word .docx 或 .doc 檔案。');
  }

  if (!markdown || markdown.trim().length < 5) {
    throw new Error('未能從此 Word 檔案擷取到文字內容（請確認檔案未受密碼保護或非純掃描圖片）。');
  }

  // Heuristic: detect if the Word document already contains alternating foreign & Chinese blocks
  const blocks = splitMarkdownBlocks(markdown).filter(
    (b) => !/^<!--PAGE:[\s\S]*-->$/.test(b.trim()) && !/^\[\^[^\]]+\]:/.test(b.trim()),
  );
  let zhCount = 0;
  let foreignCount = 0;
  for (const b of blocks) {
    if (isChineseText(b)) zhCount += 1;
    else foreignCount += 1;
  }
  const isLikelyBilingual =
    zhCount >= 2 &&
    foreignCount >= 2 &&
    Math.min(zhCount, foreignCount) / Math.max(zhCount, foreignCount) >= 0.35;

  return { markdown, isLikelyBilingual, footnoteCount, endnoteCount, totalPages };
}
