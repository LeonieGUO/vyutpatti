import { v4 as uuidv4 } from 'uuid';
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

  // Also check if it's predominantly Japanese (Hiragana / Katakana present)
  const kanaMatches = clean.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || [];
  if (kanaMatches.length > 3 && kanaMatches.length / clean.length > 0.08) {
    return false;
  }

  return cjkRatio >= 0.35;
}

/**
 * Splits markdown into logical top-level blocks (preserving fenced code blocks like ```gloss).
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

  let i = 0;
  while (i < rawBlocks.length) {
    const curr = classifyBlock(rawBlocks[i]);

    // Gloss block stands alone as source (already contains \ft translation inside)
    if (curr.kind === 'gloss') {
      paragraphs.push({
        id: uuidv4(),
        index: paragraphs.length,
        kind: 'gloss',
        source: curr.text,
        translation: '',
      });
      i += 1;
      continue;
    }

    const currIsZh = isChineseText(curr.text);
    const nextRaw = i + 1 < rawBlocks.length ? rawBlocks[i + 1] : null;
    const next = nextRaw ? classifyBlock(nextRaw) : null;

    if (!currIsZh && next && next.kind !== 'gloss') {
      const nextIsZh = isChineseText(next.text);
      // Pair foreign block with following Chinese block
      if (nextIsZh) {
        if (!title && curr.kind === 'heading' && curr.headingLevel === 1) {
          title = `${curr.text}｜${next.text}`;
        }
        paragraphs.push({
          id: uuidv4(),
          index: paragraphs.length,
          kind: curr.kind,
          headingLevel: curr.headingLevel,
          source: curr.text,
          translation: next.text,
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
        });
        i += 1;
        continue;
      }
    }

    if (!title && curr.kind === 'heading' && curr.headingLevel === 1) {
      title = curr.text;
    }

    // Unpaired block
    paragraphs.push({
      id: uuidv4(),
      index: paragraphs.length,
      kind: curr.kind,
      headingLevel: curr.headingLevel,
      source: currIsZh ? '' : curr.text,
      translation: currIsZh ? curr.text : '',
    });
    i += 1;
  }

  return { title, authors, paragraphs };
}

/**
 * Parses Gemini's structured <<<PAIR ...>>> output into ParagraphItem[].
 * Falls back to parseBilingualMarkdown if the model didn't emit markers.
 */
export function parseGeminiPairOutput(
  output: string,
  startIndex = 0,
  pageRange?: string,
): ParagraphItem[] {
  const pairRegex =
    /<<<PAIR(?:\s+kind="([^"]+)")?(?:\s+level="(\d+)")?[^>]*>>>\s*<<<SOURCE>>>([\s\S]*?)<<<TRANSLATION>>>([\s\S]*?)<<<END>>>/g;

  const items: ParagraphItem[] = [];
  let match: RegExpExecArray | null;

  while ((match = pairRegex.exec(output)) !== null) {
    const rawKind = (match[1] || 'paragraph').toLowerCase();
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
    const headingLevel = match[2] ? parseInt(match[2], 10) : undefined;
    const source = match[3].trim().replace(/^#{1,6}\s+/, (m) => (kind === 'heading' ? '' : m));
    const translation = match[4]
      .trim()
      .replace(/^#{1,6}\s+/, (m) => (kind === 'heading' ? '' : m));

    if (!source && !translation) continue;

    items.push({
      id: uuidv4(),
      index: startIndex + items.length,
      kind,
      headingLevel: kind === 'heading' ? headingLevel || 2 : undefined,
      source,
      translation,
      pageRange,
    });
  }

  if (items.length > 0) return items;

  // Graceful fallback to bilingual markdown parser
  const fallback = parseBilingualMarkdown(output);
  return fallback.paragraphs.map((p, idx) => ({
    ...p,
    index: startIndex + idx,
    pageRange,
  }));
}

/**
 * Splits long raw foreign text/Markdown into section chunks for sequential translation.
 */
export function splitTextIntoSections(rawText: string, maxCharsPerSection = 4500): string[] {
  const blocks = splitMarkdownBlocks(rawText);
  if (blocks.length === 0) return [];

  const sections: string[] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const block of blocks) {
    const isMajorHeading = /^#{1,3}\s+/.test(block.trim());

    if (
      current.length > 0 &&
      ((isMajorHeading && currentLen >= maxCharsPerSection * 0.45) ||
        currentLen + block.length > maxCharsPerSection)
    ) {
      sections.push(current.join('\n\n'));
      current = [];
      currentLen = 0;
    }

    current.push(block);
    currentLen += block.length + 2;
  }

  if (current.length > 0) {
    sections.push(current.join('\n\n'));
  }

  return sections;
}

/**
 * Generates a clean alternating bilingual Markdown file.
 */
export function exportBilingualMarkdown(doc: DocumentRecord): string {
  const lines: string[] = [
    '---',
    `title: "${doc.title.replace(/"/g, '\\"')}"`,
    ...(doc.authors ? [`authors: "${doc.authors.replace(/"/g, '\\"')}"`] : []),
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
  const lines: string[] = [
    '---',
    `title: "${doc.title.replace(/"/g, '\\"')}"`,
    ...(doc.authors ? [`authors: "${doc.authors.replace(/"/g, '\\"')}"`] : []),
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
