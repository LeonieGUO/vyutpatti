import { v4 as uuidv4 } from 'uuid';
import { optimizeAcademicLayout } from './layoutOptimizer.js';
import type { DocumentRecord, NotesMap, ParagraphItem, ParagraphKind } from './types.js';

/**
 * Counts CJK unified ideographs vs non-CJK letters (Latin/Devanagari/Tibetan/etc.)
 * Note: Tangut block U+17000–U+187FF is treated as foreign academic primary script, not Modern Chinese!
 */
export function isChineseText(text: string): boolean {
  const clean = text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#>\-\[\]()0-9\s.,;:!?'"—–“”‘’]/g, '');

  if (!clean.length) return false;

  const cjkMatches = clean.match(/[\u4E00-\u9FFF\u3400-\u4DBF]/g) || [];
  const cjkRatio = cjkMatches.length / clean.length;

  // Check if text contains Japanese Hiragana / Katakana (Chinese never uses Kana).
  // Even short headings with 1–2 kana (e.g. "資料の整理", "はじめに") must be treated as Japanese, not Chinese.
  const kanaMatches = clean.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || [];
  if (
    kanaMatches.length >= 2 ||
    (kanaMatches.length >= 1 && (clean.length <= 24 || kanaMatches.length / clean.length >= 0.03))
  ) {
    return false;
  }

  return cjkRatio >= 0.35;
}

const PAGE_MARKER_RE = /^<!--PAGE:(.+?)-->$/;

// Matches dot leaders (`. . . .`, `.....`, `……`, `····`, `____`) followed by a page number or range
const TOC_LEADER_AND_PAGE_RE =
  /(?:\s*(?:(?:\.\s*){3,}|…{2,}|·{3,}|_{4,})\s*)(\d{1,4}(?:\s*[-–—]\s*\d{1,4})?|[ivxlcdm]{1,6})\b/gi;

const TOC_LINE_RE =
  /^(.+?)\s*(?:(?:\.\s*){3,}|…{2,}|·{3,}|_{4,})\s*(\d{1,4}(?:\s*[-–—]\s*\d{1,4})?|[ivxlcdm]{1,6})\s*$/i;

/**
 * Splits collapsed single-line journal/book Table of Contents blobs and formats
 * dot-leader TOC blocks into crisp, line-by-line Markdown list items (`- Entry · **p. N**`).
 * Non-TOC prose is returned unchanged.
 */
export function detectAndFormatJournalToc(rawText: string): {
  isToc: boolean;
  formatted: string;
} {
  if (!rawText || !rawText.trim()) {
    return { isToc: false, formatted: rawText };
  }

  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  const leaderMatches = Array.from(normalized.matchAll(TOC_LEADER_AND_PAGE_RE));
  if (leaderMatches.length < 2) {
    return { isToc: false, formatted: rawText };
  }

  // First, split any collapsed single-line TOC entries where a dot-leader + page number
  // is directly followed on the same line by whitespace and the start of the next entry.
  const expanded = normalized.replace(
    /((?:(?:\.\s*){3,}|…{2,}|·{3,}|_{4,})\s*(?:\d{1,4}(?:\s*[-–—]\s*\d{1,4})?|[ivxlcdm]{1,6}))(?=[ \t]+(?=[A-Z\u00C0-\u024F\u4E00-\u9FFF「《〈（“*]))/gi,
    '$1\n',
  );

  const rawLines = expanded
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  let matchedCount = 0;
  const formattedLines: string[] = [];

  for (const line of rawLines) {
    const strippedBullet = line.replace(/^[-*•▪▫]\s+/, '').trim();
    const m = strippedBullet.match(TOC_LINE_RE);
    if (m) {
      const entryText = m[1].trim().replace(/[·.\s]+$/, '');
      const pageNum = m[2].trim();
      if (entryText) {
        matchedCount += 1;
        formattedLines.push(`- ${entryText} · **p. ${pageNum}**`);
        continue;
      }
    }
    // Keep short standalone section subheaders inside a TOC (e.g., "Articles", "Reviews")
    formattedLines.push(line);
  }

  if (matchedCount < 2 || matchedCount / Math.max(1, rawLines.length) < 0.5) {
    return { isToc: false, formatted: rawText };
  }

  return {
    isToc: true,
    formatted: formattedLines.join('\n'),
  };
}

/**
 * Lightly cleans raw PDF-extracted text on Table of Contents pages so collapsed
 * dot-leader entries are separated onto distinct lines before sending to Gemini / Antigravity.
 */
export function normalizeExtractedPdfTocText(pageText: string): string {
  if (!pageText) return pageText;
  const normalized = pageText.replace(/\r\n/g, '\n');
  const leaderHits = normalized.match(TOC_LEADER_AND_PAGE_RE);
  if (!leaderHits || leaderHits.length < 2) return pageText;

  return normalized
    .replace(
      /((?:(?:\.\s*){3,}|…{2,}|·{3,}|_{4,})\s*(?:\d{1,4}(?:\s*[-–—]\s*\d{1,4})?|[ivxlcdm]{1,6}))(?=[ \t]+(?=[A-Z\u00C0-\u024F\u4E00-\u9FFF「《〈（“*]))/gi,
      '$1\n',
    )
    .replace(/(?:\.\s*){4,}/g, ' …… ');
}

export function normalizePageLabel(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^(?:約)?第\s*\d+/.test(trimmed)) return trimmed;
  // Convert "p. 3", "pp. 3-4", "3", "3–4" into crisp "第 3 頁" / "第 3–4 頁"
  const rangeM = trimmed.match(/^(?:pp?\.?\s*)?(\d+)\s*[-–—]\s*(\d+)$/i);
  if (rangeM) {
    return rangeM[1] === rangeM[2] ? `第 ${rangeM[1]} 頁` : `第 ${rangeM[1]}–${rangeM[2]} 頁`;
  }
  const singleM = trimmed.match(/^(?:pp?\.?\s*)?(\d+)$/i);
  if (singleM) {
    return `第 ${singleM[1]} 頁`;
  }
  return trimmed;
}

function extractNoteMetaFromText(
  text: string,
  explicitId?: string,
  explicitType?: string,
): { noteId?: string; noteType?: 'footnote' | 'endnote' } {
  const cleanedExplicit = explicitId?.trim();
  const explicitNoteType: 'footnote' | 'endnote' | undefined =
    explicitType === 'endnote'
      ? 'endnote'
      : explicitType === 'footnote'
        ? 'footnote'
        : undefined;

  if (cleanedExplicit) {
    const isEnd = explicitNoteType === 'endnote' || /^e\d+/i.test(cleanedExplicit);
    return {
      noteId: cleanedExplicit.replace(/^\[?\^?|\]:?$/g, ''),
      noteType: explicitNoteType || (isEnd ? 'endnote' : 'footnote'),
    };
  }

  const mdFn = text.match(/^\[\^([^\]]+)\]:/);
  if (mdFn) {
    const id = mdFn[1].trim();
    const isEnd = explicitNoteType === 'endnote' || /^e\d+/i.test(id);
    return { noteId: id, noteType: explicitNoteType || (isEnd ? 'endnote' : 'footnote') };
  }

  const numLead = text.match(/^(?:\[(\d+)\]|(\d+)[.)：:]|\^(\d+)|(?:Note|Fn\.?|註|注)\s*(\d+)[:.：]?)\s+/i);
  if (numLead) {
    const id = numLead[1] || numLead[2] || numLead[3] || numLead[4];
    if (id) {
      return { noteId: id, noteType: explicitNoteType || 'footnote' };
    }
  }

  return { noteType: explicitNoteType };
}

/**
 * Splits markdown into logical top-level blocks (preserving fenced code blocks like ```gloss
 * and <!--PAGE:...--> markers).
 */
export function splitMarkdownBlocks(markdown: string): string[] {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;

  const flush = () => {
    const joined = current.join('\n').trim();
    if (joined) blocks.push(joined);
    current = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('```')) {
      if (!inFence) {
        if (current.length > 0) flush();
        inFence = true;
        current.push(line);
      } else {
        current.push(line);
        inFence = false;
        flush();
      }
      continue;
    }

    if (inFence) {
      current.push(line);
      continue;
    }

    if (trimmed === '') {
      flush();
      continue;
    }

    // Preserve explicit page marker comments as standalone tokens
    if (PAGE_MARKER_RE.test(trimmed)) {
      flush();
      blocks.push(trimmed);
      continue;
    }

    // Headings always stand as their own block
    if (/^#{1,6}\s+/.test(trimmed)) {
      flush();
      blocks.push(trimmed);
      continue;
    }

    // Horizontal rules separate sections
    if (/^([-*_]){3,}$/.test(trimmed)) {
      flush();
      continue;
    }

    current.push(line);
  }
  flush();

  return blocks;
}

function classifyBlock(block: string): { kind: ParagraphKind; headingLevel?: number; text: string } {
  const trimmed = block.trim();
  const headingMatch = trimmed.match(/^(#{1,6})\s+([\s\S]+)$/);
  if (headingMatch) {
    return {
      kind: 'heading',
      headingLevel: headingMatch[1].length,
      text: headingMatch[2].trim(),
    };
  }
  if (/^```gloss/i.test(trimmed)) {
    return { kind: 'gloss', text: trimmed };
  }
  if (trimmed.startsWith('>')) {
    return { kind: 'blockquote', text: trimmed };
  }
  if (/^\[\^[^\]]+\]:/.test(trimmed)) {
    return { kind: 'footnote', text: trimmed };
  }
  if (/^([-*+]|\d+\.)\s+/.test(trimmed)) {
    return { kind: 'list', text: trimmed };
  }
  return { kind: 'paragraph', text: trimmed };
}

/**
 * Parses an existing alternating bilingual Markdown file into ParagraphItem[].
 * Supports:
 *  - Alternating foreign block + Traditional Chinese block
 *  - Headings (paired if next block is a Chinese heading or single-line Chinese title)
 *  - Embedded ```gloss blocks (kept intact)
 *  - YAML frontmatter extraction (title, author)
 */
export function parseBilingualMarkdown(rawMarkdown: string): {
  title?: string;
  authors?: string;
  paragraphs: ParagraphItem[];
} {
  let content = rawMarkdown.replace(/\r\n/g, '\n').trim();
  let title: string | undefined;
  let authors: string | undefined;

  // Parse optional YAML frontmatter
  const fmMatch = content.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (fmMatch) {
    const fm = fmMatch[1];
    content = fmMatch[2].trim();
    const titleM = fm.match(/^title:\s*["']?(.+?)["']?\s*$/m);
    const authorM = fm.match(/^authors?:\s*["']?(.+?)["']?\s*$/m);
    if (titleM) title = titleM[1].trim();
    if (authorM) authors = authorM[1].trim();
  }

  const rawBlocks = splitMarkdownBlocks(content);
  const paragraphs: ParagraphItem[] = [];

  // Pre-filter <!--PAGE:...--> markers onto each logical block so bilingual pairing stays intact
  const annotatedBlocks: Array<{ raw: string; pageRange?: string }> = [];
  let activePageRange: string | undefined;
  for (const rb of rawBlocks) {
    const pm = rb.trim().match(PAGE_MARKER_RE);
    if (pm) {
      activePageRange = normalizePageLabel(pm[1]);
      continue;
    }
    annotatedBlocks.push({ raw: rb, pageRange: activePageRange });
  }

  let i = 0;
  while (i < annotatedBlocks.length) {
    const currEntry = annotatedBlocks[i];
    const curr = classifyBlock(currEntry.raw);

    // Gloss block stands alone as source (already contains \ft translation inside)
    if (curr.kind === 'gloss') {
      paragraphs.push({
        id: uuidv4(),
        index: paragraphs.length,
        kind: 'gloss',
        source: curr.text,
        translation: '',
        pageRange: currEntry.pageRange,
      });
      i += 1;
      continue;
    }

    const currIsZh = isChineseText(curr.text);
    const nextEntry = i + 1 < annotatedBlocks.length ? annotatedBlocks[i + 1] : null;
    const next = nextEntry ? classifyBlock(nextEntry.raw) : null;

    // NEVER merge two different footnote/endnote definitions (e.g. [^1]: ... and [^2]: ...) into one paragraph!
    const currNoteMeta = curr.kind === 'footnote' ? extractNoteMetaFromText(curr.text) : {};
    const nextNoteMeta = next?.kind === 'footnote' ? extractNoteMetaFromText(next.text) : {};
    const canPairAsBilingual =
      !currIsZh &&
      next &&
      next.kind !== 'gloss' &&
      (curr.kind !== 'footnote' ||
        (next.kind === 'footnote' &&
          Boolean(currNoteMeta.noteId) &&
          currNoteMeta.noteId === nextNoteMeta.noteId));

    if (canPairAsBilingual && next) {
      const nextIsZh = isChineseText(next.text);
      // Pair foreign block with following Chinese block
      if (nextIsZh) {
        if (!title && curr.kind === 'heading' && curr.headingLevel === 1) {
          title = `${curr.text}｜${next.text}`;
        }
        const srcToc =
          curr.kind === 'paragraph' || curr.kind === 'list'
            ? detectAndFormatJournalToc(curr.text)
            : { isToc: false, formatted: curr.text };
        const trToc =
          curr.kind === 'paragraph' || curr.kind === 'list'
            ? detectAndFormatJournalToc(next.text)
            : { isToc: false, formatted: next.text };
        const effectiveKind: ParagraphKind =
          srcToc.isToc || trToc.isToc ? 'list' : curr.kind;
        const isSlide = /\bSlide\s*\d+/i.test(currEntry.pageRange || nextEntry?.pageRange || '');
        const cleanSource = srcToc.isToc
          ? srcToc.formatted
          : optimizeAcademicLayout(srcToc.formatted, { isSlide, kind: effectiveKind });
        const cleanTranslation = trToc.isToc
          ? trToc.formatted
          : optimizeAcademicLayout(trToc.formatted, { isSlide, kind: effectiveKind });
        paragraphs.push({
          id: uuidv4(),
          index: paragraphs.length,
          kind: effectiveKind,
          headingLevel: curr.headingLevel,
          source: cleanSource,
          translation: cleanTranslation,
          pageRange: currEntry.pageRange || nextEntry?.pageRange,
          noteId: currNoteMeta.noteId,
          noteType: currNoteMeta.noteType,
        });
        i += 2;
        continue;
      }
    }

    // Handle single-line heading with inline bilingual separator (e.g. "## Introduction｜導論")
    if (curr.kind === 'heading' && /[｜|]/.test(curr.text)) {
      const [srcPart, ...zhParts] = curr.text.split(/[｜|]/);
      const zhPart = zhParts.join('｜').trim();
      if (!isChineseText(srcPart) && isChineseText(zhPart)) {
        if (!title && curr.headingLevel === 1) title = curr.text;
        paragraphs.push({
          id: uuidv4(),
          index: paragraphs.length,
          kind: 'heading',
          headingLevel: curr.headingLevel,
          source: srcPart.trim(),
          translation: zhPart,
          pageRange: currEntry.pageRange,
        });
        i += 1;
        continue;
      }
    }

    if (!title && curr.kind === 'heading' && curr.headingLevel === 1) {
      title = curr.text;
    }

    // Unpaired block
    const noteMeta = curr.kind === 'footnote' ? extractNoteMetaFromText(curr.text) : {};
    const tocCheck =
      curr.kind === 'paragraph' || curr.kind === 'list'
        ? detectAndFormatJournalToc(curr.text)
        : { isToc: false, formatted: curr.text };
    const finalKindUnpaired: ParagraphKind = tocCheck.isToc ? 'list' : curr.kind;
    const isSlideUnpaired = /\bSlide\s*\d+/i.test(currEntry.pageRange || '');
    const cleanUnpaired = tocCheck.isToc
      ? tocCheck.formatted
      : optimizeAcademicLayout(tocCheck.formatted, { isSlide: isSlideUnpaired, kind: finalKindUnpaired });
    paragraphs.push({
      id: uuidv4(),
      index: paragraphs.length,
      kind: finalKindUnpaired,
      headingLevel: curr.headingLevel,
      source: currIsZh ? '' : cleanUnpaired,
      translation: currIsZh ? cleanUnpaired : '',
      pageRange: currEntry.pageRange,
      noteId: noteMeta.noteId,
      noteType: noteMeta.noteType,
    });
    i += 1;
  }

  return { title, authors, paragraphs };
}

/**
 * Parses Gemini's structured <<<PAIR ...>>> output into ParagraphItem[].
 * Supports attributes in any order: kind, level, page, noteId, noteType.
 * Falls back to parseBilingualMarkdown if the model didn't emit markers.
 */
export function parseGeminiPairOutput(
  output: string,
  startIndex = 0,
  pageRange?: string,
): ParagraphItem[] {
  const pairRegex =
    /<<<PAIR([^>]*)>>>\s*<<<SOURCE>>>([\s\S]*?)<<<TRANSLATION>>>([\s\S]*?)<<<END>>>/g;

  const fallbackPage = normalizePageLabel(pageRange);
  const items: ParagraphItem[] = [];
  let match: RegExpExecArray | null;

  while ((match = pairRegex.exec(output)) !== null) {
    const attrs = match[1] || '';
    const kindM = attrs.match(/\bkind="([^"]+)"/i);
    const levelM = attrs.match(/\blevel="(\d+)"/i);
    const pageM = attrs.match(/\bpage="([^"]+)"/i);
    const noteIdM = attrs.match(/\bnoteId="([^"]+)"/i);
    const noteTypeM = attrs.match(/\bnoteType="([^"]+)"/i);

    const rawKind = (kindM?.[1] || 'paragraph').toLowerCase();
    const validKinds: ParagraphKind[] = [
      'heading',
      'paragraph',
      'blockquote',
      'gloss',
      'footnote',
      'list',
    ];
    const kind: ParagraphKind = validKinds.includes(rawKind as ParagraphKind)
      ? (rawKind as ParagraphKind)
      : 'paragraph';
    const headingLevel = levelM?.[1] ? parseInt(levelM[1], 10) : undefined;
    const rawSource = match[2].trim().replace(/^#{1,6}\s+/, (m) => (kind === 'heading' ? '' : m));
    const rawTranslation = match[3]
      .trim()
      .replace(/^#{1,6}\s+/, (m) => (kind === 'heading' ? '' : m));

    if (!rawSource && !rawTranslation) continue;

    const srcToc =
      kind === 'paragraph' || kind === 'list'
        ? detectAndFormatJournalToc(rawSource)
        : { isToc: false, formatted: rawSource };
    const trToc =
      kind === 'paragraph' || kind === 'list'
        ? detectAndFormatJournalToc(rawTranslation)
        : { isToc: false, formatted: rawTranslation };
    const finalKind: ParagraphKind = srcToc.isToc || trToc.isToc ? 'list' : kind;
    const resolvedPage = normalizePageLabel(pageM?.[1]) || fallbackPage;
    const isSlide = /\bSlide\s*\d+/i.test(resolvedPage || '');
    const source = srcToc.isToc
      ? srcToc.formatted
      : optimizeAcademicLayout(srcToc.formatted, { isSlide, kind: finalKind });
    const translation = trToc.isToc
      ? trToc.formatted
      : optimizeAcademicLayout(trToc.formatted, { isSlide, kind: finalKind });

    const noteMeta =
      finalKind === 'footnote'
        ? extractNoteMetaFromText(source || translation, noteIdM?.[1], noteTypeM?.[1])
        : {};

    items.push({
      id: uuidv4(),
      index: startIndex + items.length,
      kind: finalKind,
      headingLevel: finalKind === 'heading' ? headingLevel || 2 : undefined,
      source,
      translation,
      pageRange: resolvedPage,
      noteId: noteMeta.noteId,
      noteType: noteMeta.noteType,
    });
  }

  if (items.length > 0) return items;

  // Graceful fallback to bilingual markdown parser
  const fallback = parseBilingualMarkdown(output);
  return fallback.paragraphs.map((p, idx) => ({
    ...p,
    index: startIndex + idx,
    pageRange: p.pageRange || fallbackPage,
  }));
}

/**
 * Splits long raw foreign text/Markdown into section chunks for sequential translation,
 * carrying active <!--PAGE:...--> markers forward across chunk boundaries.
 */
export function splitTextIntoSections(rawText: string, maxCharsPerSection = 4500): string[] {
  const blocks = splitMarkdownBlocks(rawText);
  if (blocks.length === 0) return [];

  const sections: string[] = [];
  let current: string[] = [];
  let currentLen = 0;
  let currentPageMarker: string | null = null;

  for (const block of blocks) {
    const trimmed = block.trim();
    if (PAGE_MARKER_RE.test(trimmed)) {
      currentPageMarker = trimmed;
      current.push(trimmed);
      continue;
    }

    const isMajorHeading = /^#{1,3}\s+/.test(trimmed);

    if (
      current.length > 0 &&
      ((isMajorHeading && currentLen >= maxCharsPerSection * 0.45) ||
        currentLen + block.length > maxCharsPerSection)
    ) {
      sections.push(current.join('\n\n'));
      current = currentPageMarker ? [currentPageMarker] : [];
      currentLen = currentPageMarker ? currentPageMarker.length : 0;
    }

    current.push(block);
    currentLen += block.length + 2;
  }

  if (current.length > 0 && current.some((b) => !PAGE_MARKER_RE.test(b.trim()))) {
    sections.push(current.join('\n\n'));
  }

  return sections;
}

/**
 * Generates a clean alternating bilingual Markdown file.
 */
export function exportBilingualMarkdown(doc: DocumentRecord): string {
  const authorsStr = Array.isArray(doc.authors)
    ? doc.authors.join(', ')
    : typeof doc.authors === 'string'
      ? doc.authors
      : '';
  const lines: string[] = [
    '---',
    `title: "${String(doc.title || '').replace(/"/g, '\\"')}"`,
    ...(authorsStr ? [`authors: "${authorsStr.replace(/"/g, '\\"')}"`] : []),
    `source_lang: ${doc.sourceLang}`,
    `domain: ${doc.domain}`,
    `created: ${doc.createdAt}`,
    `updated: ${doc.updatedAt}`,
    '---',
    '',
  ];

  for (const p of doc.paragraphs) {
    if (p.kind === 'heading') {
      const hashes = '#'.repeat(Math.min(Math.max(p.headingLevel || 2, 1), 6));
      if (p.source) lines.push(`${hashes} ${p.source}`, '');
      if (p.translation) lines.push(`${hashes} ${p.translation}`, '');
    } else if (p.kind === 'gloss') {
      if (p.source) lines.push(p.source, '');
      if (p.translation) lines.push(p.translation, '');
    } else {
      if (p.source) lines.push(p.source, '');
      if (p.translation) lines.push(p.translation, '');
    }
  }

  return lines.join('\n').trim() + '\n';
}

const MODE_LABELS: Record<string, string> = {
  quick: '快速解惑',
  etymology: '語文與詞源剖析',
  deep_seminar: '深度學術輔導',
  gloss: '原典逐詞 Gloss',
  sourcing: '聯網學術溯源',
};

/**
 * Generates an Obsidian-compatible study Markdown export with bilingual text + interleaved Q&A callouts.
 */
export function exportObsidianNotesMarkdown(doc: DocumentRecord, notesMap: NotesMap): string {
  const authorsStr = Array.isArray(doc.authors)
    ? doc.authors.join(', ')
    : typeof doc.authors === 'string'
      ? doc.authors
      : '';
  const lines: string[] = [
    '---',
    `title: "${String(doc.title || '').replace(/"/g, '\\"')}"`,
    ...(authorsStr ? [`authors: "${authorsStr.replace(/"/g, '\\"')}"`] : []),
    `tags: [bilingual-reading, philology, ${doc.domain}]`,
    `source_lang: ${doc.sourceLang}`,
    `exported_at: ${new Date().toISOString()}`,
    '---',
    '',
  ];

  for (const p of doc.paragraphs) {
    if (p.kind === 'heading') {
      const hashes = '#'.repeat(Math.min(Math.max(p.headingLevel || 2, 1), 6));
      if (p.source && p.translation) {
        lines.push(`${hashes} ${p.source}｜${p.translation}`, '');
      } else {
        lines.push(`${hashes} ${p.source || p.translation}`, '');
      }
    } else {
      if (p.source) lines.push(p.source, '');
      if (p.translation) lines.push(p.translation, '');
    }

    if (p.glossMarkdown && p.glossMarkdown.trim()) {
      lines.push(p.glossMarkdown.trim(), '');
    }

    if (p.userNote && p.userNote.trim()) {
      const tagStr = p.tags && p.tags.length > 0 ? ` · ${p.tags.map((t) => `#${t}`).join(' ')}` : '';
      lines.push(`> [!tip] 我的研讀筆記（§${p.index + 1}${p.bookmarked ? ' · ★ 書籤' : ''}${tagStr}）`);
      for (const nl of p.userNote.trim().split('\n')) {
        lines.push(`> ${nl}`);
      }
      lines.push('');
    } else if (p.bookmarked) {
      lines.push(`> [!quote] ★ 已打書籤重點（§${p.index + 1}）`, '');
    }

    const thread = notesMap[p.id];
    if (thread && thread.messages.length > 0) {
      lines.push(`> [!note]- Gemini 研讀筆記（§${p.index + 1} · 共 ${Math.ceil(thread.messages.length / 2)} 輪問答）`);
      for (const msg of thread.messages) {
        if (msg.role === 'user') {
          const modeTag = msg.mode ? `【${MODE_LABELS[msg.mode] || msg.mode}】` : '';
          const quotePart = msg.selectedText ? `（圈選：「${msg.selectedText}」）` : '';
          lines.push(`> **提問 ${modeTag}${quotePart}：** ${msg.content.replace(/\n/g, '\n> ')}`);
          lines.push('>');
        } else {
          const contentLines = msg.content.split('\n');
          for (const cl of contentLines) {
            lines.push(`> ${cl}`);
          }
          if (msg.citations && msg.citations.length > 0) {
            lines.push('>');
            lines.push('> **參考溯源：**');
            for (const c of msg.citations) {
              if (c.url) {
                lines.push(`> - [${c.title || c.url}](${c.url})`);
              }
            }
          }
          lines.push('>', '> ---', '>');
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}
