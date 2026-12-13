import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import mammoth from 'mammoth';
import { isChineseText, splitMarkdownBlocks } from './bilingualParser.js';
import { htmlToAcademicMarkdown } from './dwBlogsService.js';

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

interface ParsedWordNote {
  id: string;
  displayNum: string;
  type: 'footnote' | 'endnote';
  text: string;
  pageLabel?: string;
}

/**
 * Extracts text from a single <w:p> XML fragment while preserving inline footnote/endnote refs
 * and detecting page breaks (<w:lastRenderedPageBreak/>, <w:br w:type="page"/>, <w:pageBreakBefore/>).
 */
function parseWordParagraphXml(
  pXml: string,
  footnoteNumMap: Map<string, string>,
  endnoteNumMap: Map<string, string>,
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

  // Tokenize meaningful inline elements in document order
  const tokenRe =
    /<w:lastRenderedPageBreak\b[^>]*\/?>|<w:br\b[^>]*\/?>|<w:tab\b[^>]*\/?>|<w:footnoteReference\b[^>]*w:id="([^"]+)"[^>]*\/?>|<w:endnoteReference\b[^>]*w:id="([^"]+)"[^>]*\/?>|<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/gi;

  const parts: string[] = [];
  let seenText = false;
  let pageBreakAtStart = pageBreakBefore;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(pXml)) !== null) {
    const full = m[0];
    if (/^<w:lastRenderedPageBreak/i.test(full)) {
      if (!seenText) pageBreakAtStart = true;
      else midPageBreaks += 1;
    } else if (/^<w:br/i.test(full)) {
      if (/w:type="page"/i.test(full)) {
        if (!seenText) pageBreakAtStart = true;
        else midPageBreaks += 1;
      } else {
        parts.push('\n');
      }
    } else if (/^<w:tab/i.test(full)) {
      parts.push(' ');
    } else if (m[1]) {
      const rawId = m[1];
      const displayNum = footnoteNumMap.get(rawId) || rawId;
      parts.push(`[^${displayNum}]`);
      citedFootnotes.push(displayNum);
      seenText = true;
    } else if (m[2]) {
      const rawId = m[2];
      const displayNum = endnoteNumMap.get(rawId) || `e${rawId}`;
      parts.push(`[^${displayNum}]`);
      citedEndnotes.push(displayNum);
      seenText = true;
    } else if (m[3] !== undefined) {
      const decoded = decodeXmlEntities(m[3]);
      if (decoded.trim()) seenText = true;
      parts.push(decoded);
    }
  }

  const text = parts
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

function extractWordNotesXml(
  xml: string | undefined,
  type: 'footnote' | 'endnote',
): { notes: ParsedWordNote[]; idToDisplay: Map<string, string> } {
  const notes: ParsedWordNote[] = [];
  const idToDisplay = new Map<string, string>();
  if (!xml) return { notes, idToDisplay };

  const tag = type === 'footnote' ? 'w:footnote' : 'w:endnote';
  const noteRe = new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  let seq = 1;
  let m: RegExpExecArray | null;

  while ((m = noteRe.exec(xml)) !== null) {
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
      const tMatches = pXml.matchAll(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/gi);
      let line = '';
      for (const tm of tMatches) {
        line += decodeXmlEntities(tm[1]);
      }
      const cleaned = line.trim();
      if (cleaned) textChunks.push(cleaned);
    }

    const noteText = textChunks.join('\n').trim();
    if (!noteText) continue;

    const displayNum = type === 'footnote' ? String(seq) : `e${seq}`;
    seq += 1;
    idToDisplay.set(rawId, displayNum);
    notes.push({
      id: rawId,
      displayNum,
      type,
      text: noteText,
    });
  }

  return { notes, idToDisplay };
}

/**
 * Extracts rich academic Markdown directly from OOXML .docx, preserving:
 *  - Exact Word page numbers (via <w:lastRenderedPageBreak/> / <w:br w:type="page"/>, with clean estimate fallback)
 *  - Inline [^1] footnote refs & [^e1] endnote refs
 *  - Full footnote & endnote texts tagged with their originating page!
 */
function extractDocxOoxmlToMarkdown(buffer: Buffer): {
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
  const docXml = entries.get('word/document.xml');
  if (!docXml) return null;

  const { notes: footnotes, idToDisplay: fnMap } = extractWordNotesXml(
    entries.get('word/footnotes.xml'),
    'footnote',
  );
  const { notes: endnotes, idToDisplay: enMap } = extractWordNotesXml(
    entries.get('word/endnotes.xml'),
    'endnote',
  );

  const hasExactPageBreaks =
    /<w:lastRenderedPageBreak\b|<w:br\b[^>]*w:type="page"|<w:pageBreakBefore\b/i.test(docXml);

  // Extract body paragraphs (preserve order)
  const bodyMatch = docXml.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/i);
  const bodyXml = bodyMatch ? bodyMatch[1] : docXml;
  const paraXmls = bodyXml.match(/<w:p\b[\s\S]*?<\/w:p>/gi) || [];

  const fnByDisplay = new Map(footnotes.map((n) => [n.displayNum, n]));
  const enByDisplay = new Map(endnotes.map((n) => [n.displayNum, n]));

  let currentPage = 1;
  let charsOnEstimatedPage = 0;
  const ESTIMATED_CHARS_PER_PAGE = 2100;

  const outBlocks: string[] = [];
  let lastEmittedPageLabel = '';

  const formatPageLabel = (pageNum: number, endPageNum?: number): string => {
    const prefix = hasExactPageBreaks ? '第' : '約第';
    if (endPageNum && endPageNum > pageNum) {
      return `${prefix} ${pageNum}–${endPageNum} 頁`;
    }
    return `${prefix} ${pageNum} 頁`;
  };

  for (const pXml of paraXmls) {
    const parsed = parseWordParagraphXml(pXml, fnMap, enMap);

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
    if (pageLabel !== lastEmittedPageLabel) {
      outBlocks.push(`<!--PAGE:${pageLabel}-->`);
      lastEmittedPageLabel = pageLabel;
    }

    // Record originating page for cited footnotes/endnotes
    for (const fnId of parsed.citedFootnotes) {
      const fn = fnByDisplay.get(fnId);
      if (fn && !fn.pageLabel) fn.pageLabel = formatPageLabel(startPage);
    }
    for (const enId of parsed.citedEndnotes) {
      const en = enByDisplay.get(enId);
      if (en && !en.pageLabel) en.pageLabel = formatPageLabel(startPage);
    }

    if (parsed.headingLevel) {
      outBlocks.push(`${'#'.repeat(parsed.headingLevel)} ${parsed.text}`);
    } else {
      outBlocks.push(parsed.text);
    }

    if (!hasExactPageBreaks) {
      charsOnEstimatedPage += parsed.text.length + 80;
    }
  }

  // Append all footnotes & endnotes with explicit page markers so both bilingual & Gemini translation preserve them
  for (const fn of footnotes) {
    if (fn.pageLabel && fn.pageLabel !== lastEmittedPageLabel) {
      outBlocks.push(`<!--PAGE:${fn.pageLabel}-->`);
      lastEmittedPageLabel = fn.pageLabel;
    }
    outBlocks.push(`[^${fn.displayNum}]: ${fn.text.replace(/\n+/g, ' ')}`);
  }

  for (const en of endnotes) {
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
    footnoteCount: footnotes.length,
    endnoteCount: endnotes.length,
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
    const tmpFile = path.join(os.tmpdir(), `vyutpatti_doc_${Date.now()}_${Math.random().toString(36).slice(2)}.doc`);
    fs.writeFileSync(tmpFile, buffer);
    execFile(
      '/usr/bin/textutil',
      ['-convert', 'html', '-stdout', tmpFile],
      { maxBuffer: 25 * 1024 * 1024 },
      (err, stdout) => {
        try {
          fs.unlinkSync(tmpFile);
        } catch {
          // ignore
        }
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
  });
}

export async function extractWordToAcademicMarkdown(
  buffer: Buffer,
  filename: string,
): Promise<{ markdown: string; isLikelyBilingual: boolean }> {
  const lower = filename.toLowerCase();
  let markdown = '';

  if (lower.endsWith('.docx')) {
    const ooxml = extractDocxOoxmlToMarkdown(buffer);
    if (ooxml && ooxml.markdown.length >= 20) {
      markdown = ooxml.markdown;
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
  const blocks = splitMarkdownBlocks(markdown).filter((b) => !/^<!--PAGE:[\s\S]*-->$/.test(b.trim()));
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

  return { markdown, isLikelyBilingual };
}
