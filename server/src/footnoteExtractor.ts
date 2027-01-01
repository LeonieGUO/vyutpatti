import type { DocumentRecord, ParagraphItem } from './types.js';

const CIRCLED_TO_NUM: Record<string, string> = {
  '①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5', '⑥': '6', '⑦': '7', '⑧': '8', '⑨': '9', '⑩': '10',
  '⑪': '11', '⑫': '12', '⑬': '13', '⑭': '14', '⑮': '15', '⑯': '16', '⑰': '17', '⑱': '18', '⑲': '19', '⑳': '20',
};
const SUPER_TO_ASCII: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
};

const TOC_LINE_RE = /(?:\.{4,}|…{2,}|⋯{2,}|・{3,}|•\s*•)\s*\d+\s*$/;
const SECTION_BREAK_RE =
  /^(?:#{1,6}\s+|第[一二三四五六七八九十百\d]+[章节節回部篇]\s*\S|[一二三四五六七八九十]+、\S|\d+\.\d+(?:\.\d+)?\s+\S)/;

const STAR_NOTE_BODY_RE =
  /^(?:Рукопись\s+получена|Author['’]?s?\s+note|This\s+(?:article|paper|work|study|research)|We\s+express|I\s+(?:am|would\s+like\s+to)\s+thank|Supported\s+by|Funded\s+by|本文|作者|收稿日期|基金|感謝|感谢|謹向|谨向|致謝|致谢)/i;

const STRONG_FN_BODY_RE =
  /^(?:See\b|Cf\.|Ibid\b|Op\.\s*cit|Vgl\.|См\.|参见|參見|详见|詳見|另见|另見|见|見|同上|同前|同注|同註|按[：:]|关于|關於|有关|有關|此处|此處|这里|這裏|這是|这是|此为|此為|此乃|即[：:「“《]|谓|謂|For\s*(?:example|details?|more|a\b|the\b)|According\s*to\b|Following\b|In\s+(?:this|the|fact|addition|particular|general|other|my|his|her)|On\s+(?:the|this|these)|The\s+(?:Tangut|Tibetan|Chinese|Sanskrit|author|term|word|text|manuscript|fragment|original|first|second|same|following|numbers?|English|Russian|Japanese)|This\s+(?:is|was|term|text|word|paper|article|study|passage|edition|translation)|Here\b|Note\s+that\b|It\s+(?:is|was|should|may|can)|There\s+(?:is|are)|However\b|Although\b|As\s+(?:noted|mentioned|shown|far)|Also\b|Compare\b|Lit\.|Literally\b|E\.g\.|I\.e\.|例如|比如|比如說|比如说|如[：:《「“]|（[唐宋元明清俄日德法英美]）|\[[唐宋元明清俄日德法英美]\]|\(\d+\)[\u4e00-\u9fffA-Za-z]|《[^》]{1,40}》[，,：:（(]|[A-ZÀ-ÖØ-Þ][A-Za-zÀ-ÖØ-öø-ÿ\-']+(?:\s+[A-Z]\.?)?(?:,\s*[A-Z]\.?)?(?:\s+(?:and|&)\s+[A-Z][A-Za-z\-']+)?\s+(?:18|19|20)\d{2}\b|[\u4e00-\u9fff]{2,4}[：:《])/;

const STRONG_INLINE_CIRCLED_BODY_RE =
  /^(?:详见|詳見|参见|參見|另见|另見|见|見|同上|同前|俄羅斯|俄罗斯|（[唐宋元明清俄日德法英美]）|\[[唐宋元明清俄日德法英美]\]|[\u4e00-\u9fff]{2,4}[：:《]|《[^》]+》)/;

const PUBLISHER_NOISE_RE = /^(?:[Ö©®\s]*Springer(?:\s+Nature)?|\[Springer[^\]]*\]|Routledge|Brill|De Gruyter|Oxford University Press|Cambridge University Press)$/i;

interface ParsedNoteLine {
  noteId: string;
  numVal: number | null;
  kind: 'circled' | 'numbered' | 'star' | 'md' | 'superscript';
  body: string;
  strong: boolean;
}

export interface ExtractedFootnote {
  noteId: string;
  text: string;
}

function normalizeHeaderSkeleton(line: string): string | null {
  const t = line.trim();
  if (!t || t.length < 4 || t.length > 56) return null;
  if (!/\d/.test(t) || !/[A-Za-z\u4e00-\u9fff]/.test(t)) return null;
  if (TOC_LINE_RE.test(t) || SECTION_BREAK_RE.test(t)) return null;
  // Require a page number at start or end of a short running header (e.g. `780 Z.Ma` or `Z. Ma 781`)
  if (!/^(?:\d{1,4}[\s\u3000]+\S.*|\S.+[\s\u3000]+\d{1,4})$/.test(t)) return null;
  return t.replace(/\d+/g, '#').replace(/[\s\u3000]+/g, ' ').toLowerCase();
}

/**
 * Finds repeating PDF page running headers (e.g. `780 Z.Ma`, `782 Z. Ma`) across a document.
 * Only flags short page-numbered lines whose digit-normalized pattern recurs on >= 3 paragraphs.
 */
export function detectRunningHeaderSkeletons(paragraphs: ParagraphItem[]): Set<string> {
  const counts = new Map<string, number>();
  for (const p of paragraphs) {
    if (p.kind === 'gloss' || p.kind === 'footnote') continue;
    const seenInPara = new Set<string>();
    for (const rawLine of (p.source || '').split('\n')) {
      const skel = normalizeHeaderSkeleton(rawLine);
      if (skel && !seenInPara.has(skel)) {
        seenInPara.add(skel);
        counts.set(skel, (counts.get(skel) || 0) + 1);
      }
    }
  }
  const result = new Set<string>();
  for (const [skel, cnt] of counts.entries()) {
    if (cnt >= 3) result.add(skel);
  }
  return result;
}

function isNoiseLine(line: string, headerSkeletons: Set<string>): boolean {
  const t = line.trim();
  if (!t) return false;
  if (PUBLISHER_NOISE_RE.test(t)) return true;
  if (headerSkeletons.size > 0) {
    const skel = normalizeHeaderSkeleton(t);
    if (skel && headerSkeletons.has(skel)) return true;
  }
  return false;
}

function preCleanPdfText(text: string, headerSkeletons: Set<string>): string {
  let out = text.replace(/\r\n/g, '\n').replace(/\uFFFC/g, '');
  out = out.replace(/([。，、；：？！？」』）"”’.\u4e00-\u9fff])\n([①-⑳])\n(?=[^\n①-⑳\s])/g, '$1$2');
  out = out.replace(/([。，、；：？！？」』）"”’.\u4e00-\u9fff])\n([①-⑳])(?=\n|$)/g, '$1$2');
  out = out.replace(/([^\n]) ([①]) ([^\n]+)/g, (full, before: string, mark: string, rest: string) =>
    STRONG_INLINE_CIRCLED_BODY_RE.test(rest.trim()) ? `${before}\n${mark} ${rest}` : full,
  );
  return out
    .split('\n')
    .map((line) => (isNoiseLine(line, headerSkeletons) ? '\u0000PAGEBREAK\u0000' : line))
    .join('\n');
}

function parseFootnoteLine(rawLine: string): ParsedNoteLine | null {
  const t = rawLine.trim();
  if (!t || TOC_LINE_RE.test(t) || SECTION_BREAK_RE.test(t)) return null;

  // 1. Markdown footnote definition `[^1]: ...`
  const mdM = t.match(/^\[\^([^\]]+)\]:\s*(.+)$/);
  if (mdM) {
    const num = /^\d+$/.test(mdM[1]) ? Number(mdM[1]) : null;
    return { noteId: mdM[1].trim(), numVal: num, kind: 'md', body: mdM[2].trim(), strong: true };
  }

  // 2. Circled footnote definition `① 详见...` (requires whitespace after circled marker!)
  const circM = t.match(/^([①-⑳])[\s\u3000]+(.+)$/);
  if (circM) {
    const id = CIRCLED_TO_NUM[circM[1]];
    return { noteId: id, numVal: Number(id), kind: 'circled', body: circM[2].trim(), strong: true };
  }

  // 3. Star author/receipt/funding note `* Рукопись получена...` / `* We express our thankfulness...`
  const starM = t.match(/^\*\s+(.+)$/);
  if (starM && STAR_NOTE_BODY_RE.test(starM[1].trim())) {
    return { noteId: '*', numVal: null, kind: 'star', body: starM[1].trim(), strong: true };
  }

  const supM = t.match(/^([¹²³⁴⁵⁶⁷⁸⁹][⁰¹²³⁴⁵⁶⁷⁸⁹]{0,2})[\s\u3000]+(.+)$/);
  if (supM) {
    const ascii = Array.from(supM[1]).map((c) => SUPER_TO_ASCII[c] ?? '').join('');
    const num = Number(ascii);
    if (num >= 1 && num <= 499) {
      return { noteId: ascii, numVal: num, kind: 'superscript', body: supM[2].trim(), strong: STRONG_FN_BODY_RE.test(supM[2].trim()) };
    }
  }
  const numM = t.match(/^(\d{1,3})[\s\u3000]+(.+)$/) || t.match(/^(\d{1,3})((?:For(?:a\s|\s*example|\s+the|\s+details)|See\s+|Cf\.|Ibid\b|According\s*to).+)$/);
  if (numM) {
    const num = Number(numM[1]);
    const body = numM[2].trim();
    if (num >= 1 && num <= 499 && body.length >= 6 && !/^(?:年|月|日|世紀|世纪|冊|册|卷|頁|页|%|px|mm|cm)\b/.test(body)) {
      return { noteId: String(num), numVal: num, kind: 'numbered', body, strong: STRONG_FN_BODY_RE.test(body) };
    }
  }

  return null;
}

function splitSegmentFootnotes(
  rawText: string,
  headerSkeletons: Set<string>,
): { bodyText: string; footnotes: ExtractedFootnote[]; cleanedNoise: boolean } {
  if (!rawText || !rawText.trim()) {
    return { bodyText: rawText, footnotes: [], cleanedNoise: false };
  }

  const preCleaned = preCleanPdfText(rawText, headerSkeletons);
  const hadNoise = preCleaned !== rawText.replace(/\r\n/g, '\n');
  const lines = preCleaned.split('\n');

  const bodyLines: string[] = [];
  const extracted: ExtractedFootnote[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line === '\u0000PAGEBREAK\u0000') {
      i += 1;
      continue;
    }

    const parsed = parseFootnoteLine(line);
    if (!parsed) {
      bodyLines.push(line);
      i += 1;
      continue;
    }

    // Collect a candidate contiguous footnote run starting at line i
    const run: Array<ParsedNoteLine & { lines: string[] }> = [{ ...parsed, lines: [parsed.body] }];
    let j = i + 1;
    while (j < lines.length) {
      const nextRaw = lines[j];
      if (nextRaw === '\u0000PAGEBREAK\u0000') {
        j += 1;
        break;
      }
      const nextTrim = nextRaw.trim();
      if (!nextTrim) {
        j += 1;
        break;
      }
      if (SECTION_BREAK_RE.test(nextTrim)) {
        break;
      }
      const nextParsed = parseFootnoteLine(nextRaw);
      if (nextParsed) {
        const prevItem = run[run.length - 1];
        const ascending =
          nextParsed.kind === 'star' ||
          prevItem.kind === 'star' ||
          (prevItem.numVal !== null &&
            nextParsed.numVal !== null &&
            nextParsed.numVal >= prevItem.numVal + 1 &&
            nextParsed.numVal <= prevItem.numVal + 5);
        if (ascending) {
          run.push({ ...nextParsed, lines: [nextParsed.body] });
          j += 1;
          continue;
        }
        break;
      }
      // Continuation line of the current footnote (stop if we clearly hit a long standalone prose break after a short single weak note)
      run[run.length - 1].lines.push(nextTrim);
      j += 1;
    }

    const strongCount = run.filter((r) => r.strong).length;
    const isMultiAsc =
      run.length >= 2 &&
      (run.every((r) => r.kind !== 'numbered') || strongCount >= 1);
    const hasTrailingBody = lines.slice(j).some((l) => l.trim() && l !== '\u0000PAGEBREAK\u0000');
    const isValidSingle =
      run.length === 1 &&
      run[0].strong &&
      (run[0].kind !== 'numbered' ||
        !hasTrailingBody ||
        (j > i + 1 && lines[j - 1] === '\u0000PAGEBREAK\u0000') ||
        (j < lines.length && SECTION_BREAK_RE.test(lines[j].trim())));

    if (isMultiAsc || isValidSingle) {
      for (const item of run) {
        const joined = item.lines
          .join(' ')
          .replace(/([\u4e00-\u9fff，、；：（）「」《》])\s+([\u4e00-\u9fff（《「“])/g, '$1$2')
          .replace(/\s{2,}/g, ' ')
          .trim();
        extracted.push({ noteId: item.noteId, text: joined });
      }
      i = j;
    } else {
      bodyLines.push(line);
      i += 1;
    }
  }

  const bodyText = bodyLines
    .join('\n')
    .replace(/\u0000PAGEBREAK\u0000/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { bodyText, footnotes: extracted, cleanedNoise: hadNoise };
}

/**
 * Extracts mixed PDF footnotes embedded in `kind: 'paragraph'` blocks into structured
 * `kind: 'footnote'` ParagraphItems synced with the Reader's Footnote Side Panel.
 * Preserves fenced code/gloss blocks, original body paragraph IDs (for notes.json),
 * bookmarks, tags, user notes, and lockstep bilingual source/translation alignment.
 */
export function extractDocumentFootnotes(doc: DocumentRecord): {
  paragraphs: ParagraphItem[];
  extractedCount: number;
  cleanedCount: number;
} {
  const headerSkeletons = detectRunningHeaderSkeletons(doc.paragraphs);
  const out: ParagraphItem[] = [];
  let extractedCount = 0;
  let cleanedCount = 0;

  for (const p of doc.paragraphs) {
    if (p.kind === 'gloss' || p.kind === 'footnote' || p.kind === 'heading' || /```/.test(p.source || '')) {
      out.push(p);
      continue;
    }

    const srcSplit = splitSegmentFootnotes(p.source || '', headerSkeletons);
    const sameText = (p.translation || '').trim() === (p.source || '').trim();
    const zhSplit = sameText
      ? srcSplit
      : splitSegmentFootnotes(p.translation || '', headerSkeletons);

    const hasExtracted = srcSplit.footnotes.length > 0;
    const anyChanged =
      hasExtracted ||
      srcSplit.cleanedNoise ||
      srcSplit.bodyText !== (p.source || '') ||
      (!sameText && zhSplit.bodyText !== (p.translation || ''));

    if (!anyChanged) {
      out.push(p);
      continue;
    }

    cleanedCount += 1;

    if (!hasExtracted) {
      out.push({
        ...p,
        source: srcSplit.bodyText,
        translation: sameText ? srcSplit.bodyText : zhSplit.bodyText,
      });
      continue;
    }

    // Build matched translation map by noteId for bilingual documents
    const zhFnById = new Map<string, string>();
    for (const fn of zhSplit.footnotes) {
      if (!zhFnById.has(fn.noteId)) zhFnById.set(fn.noteId, fn.text);
    }

    const hasBody = Boolean(srcSplit.bodyText.trim());
    if (hasBody) {
      out.push({
        ...p,
        source: srcSplit.bodyText,
        translation: sameText ? srcSplit.bodyText : zhSplit.bodyText,
      });
    }

    srcSplit.footnotes.forEach((fn, idx) => {
      const fnTranslation = sameText
        ? fn.text
        : zhFnById.get(fn.noteId) ?? zhSplit.footnotes[idx]?.text ?? '';
      const prefix = fn.noteId === '*' ? '* ' : `[^${fn.noteId}]: `;
      out.push({
        id: !hasBody && idx === 0 ? p.id : `${p.id}-fn-${fn.noteId}-${idx + 1}`,
        index: out.length,
        kind: 'footnote',
        noteId: fn.noteId,
        noteType: 'footnote',
        pageRange: p.pageRange,
        source: `${prefix}${fn.text}`,
        translation: fnTranslation ? `${prefix}${fnTranslation}` : '',
        ...(!hasBody && idx === 0
          ? { bookmarked: p.bookmarked, tags: p.tags, userNote: p.userNote }
          : {}),
      });
      extractedCount += 1;
    });
  }

  // Re-sequence indices deterministically
  const reindexed = out.map((item, idx) => (item.index === idx ? item : { ...item, index: idx }));
  return { paragraphs: reindexed, extractedCount, cleanedCount };
}
