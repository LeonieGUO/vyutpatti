import type { AppSettings, ReadingProgress } from '../types';

export const LAST_OPENED_DOC_KEY = 'vyutpatti:last-doc-id';
export const OUTLINE_SIDEBAR_OPEN_KEY = 'vyutpatti:outline-sidebar-open';

export function readLocalProgress(docId: string): ReadingProgress | null {
  try {
    const raw = localStorage.getItem(`vyutpatti:progress:${docId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ReadingProgress;
    if (parsed && typeof parsed.paragraphId === 'string' && typeof parsed.paragraphIndex === 'number') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function writeLocalProgress(docId: string, progress: ReadingProgress): void {
  try {
    localStorage.setItem(`vyutpatti:progress:${docId}`, JSON.stringify(progress));
  } catch {
    // ignore
  }
}

export function pickFreshestProgress(
  serverProgress?: ReadingProgress | null,
  localProgress?: ReadingProgress | null,
): ReadingProgress | null {
  if (serverProgress && localProgress) {
    return (localProgress.updatedAt || '') > (serverProgress.updatedAt || '')
      ? localProgress
      : serverProgress;
  }
  return serverProgress || localProgress || null;
}

const SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
};

const CIRCLED_NUM_MAP: Record<string, string> = {
  '①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5',
  '⑥': '6', '⑦': '7', '⑧': '8', '⑨': '9', '⑩': '10',
  '⑪': '11', '⑫': '12', '⑬': '13', '⑭': '14', '⑮': '15',
  '⑯': '16', '⑰': '17', '⑱': '18', '⑲': '19', '⑳': '20',
};

const ABBREV_BEFORE_DOT_RE =
  /(?:^|[\s(\[「『（])(?:pp?|vols?|nos?|ch|chap|figs?|pls?|inv|fols?|ff?|vs?|mss?|nn?|ss?|ll?|ed|ser|pt|fasc|sect|art|par|ca|cf|st|dr|mr|ms|mt|no|nr|bd|hrsg|s|t)\.$/i;

const BARE_PUNCT_FOOTNOTE_RE =
  /(?<=[.,;:?!\u201d\u2019\)\]。，；：？！？」』）\*])(\d{1,3})(?=(?:\s|$|[.,;:?!，。；：、\u201d\u2019」』）\)\]《「『“（\u4E00-\u9FFF]))/g;

/**
 * Checks whether a bare punctuation-attached digit match (e.g. `.1`, `。1`, `”2`, `,3`, `1302,8`)
 * is a genuine flattened PDF footnote citation rather than a decimal (`1.5`), thousands (`1,000`),
 * page/volume abbreviation (`p. 1`, `vol.2`), or numeric range (`1–5`).
 */
export function isSafeBareFootnoteMatch(
  text: string,
  digitStart: number,
  digitEnd: number,
  num: string,
  knownIds: Set<string>,
): boolean {
  if (!knownIds.has(num)) return false;
  if (digitStart < 1) return false;
  const punct = text[digitStart - 1];
  const nextChar = digitEnd < text.length ? text[digitEnd] : '';
  // Reject ranges / fractions / timestamps like `.1-5`, `.1–3`, `.1/2`, `.1:3`
  if (nextChar && /[-–—/:]/.test(nextChar)) return false;

  const prevBeforePunct = digitStart >= 2 ? text[digitStart - 2] : '';
  if (punct === '.') {
    // Reject decimals & journal issue numbers like `1.5`, `145.1`, `v1.51.0`
    if (/\d/.test(prevBeforePunct)) return false;
    // Reject bibliographic abbreviations like `p.1`, `vol.2`, `inv.3`
    const lookbehind = text.slice(Math.max(0, digitStart - 14), digitStart);
    if (ABBREV_BEFORE_DOT_RE.test(lookbehind)) return false;
  } else if (punct === ',') {
    // Reject thousands separators like `1,000` (digit before comma AND 3 digits after comma)
    // Allow year + comma + footnote like `1302,8 ` (1–2 digits after comma, not 3-digit group)
    if (/\d/.test(prevBeforePunct) && num.length === 3) return false;
  } else if (punct === ':') {
    // Reject ratios/citations like `12:34` or `ECMS: 213`
    if (/\d/.test(prevBeforePunct)) return false;
  }
  return true;
}

export function inferFootnoteMeta(
  p: { kind: string; source: string; translation: string; noteId?: string; noteType?: 'footnote' | 'endnote' },
  fallbackSeq: number,
  inEndnotesSection: boolean,
): { isNote: boolean; noteId: string; noteType: 'footnote' | 'endnote' } {
  const srcTrim = (p.source || '').trim();
  const zhTrim = (p.translation || '').trim();
  const isExplicitFn = p.kind === 'footnote';
  const mdDefMatch = (srcTrim || zhTrim).match(/^\[\^([^\]]+)\]:/);
  const isNote = isExplicitFn || Boolean(mdDefMatch);
  if (!isNote) return { isNote: false, noteId: '', noteType: 'footnote' };

  let noteId = p.noteId?.trim() || mdDefMatch?.[1]?.trim() || '';
  if (!noteId) {
    // Unnumbered author's note / acknowledgements footnote shouldn't steal noteId "1"
    if (/^(?:\*?\s*author['’]s?\s+note|^\*\s+|作者按|致謝|鳴謝)/i.test(srcTrim || zhTrim)) {
      noteId = '*';
    } else {
      const numLead = (srcTrim || zhTrim).match(
        /^(?:\[(\d+)\]|(\d+)[.)：:]|\^(\d+)|(?:Note|Fn\.?|註|注)\s*(\d+)[:.：]?)\s+/i,
      );
      noteId = numLead?.[1] || numLead?.[2] || numLead?.[3] || numLead?.[4] || String(fallbackSeq);
    }
  }
  const noteType: 'footnote' | 'endnote' =
    p.noteType || (/^e\d+/i.test(noteId) || inEndnotesSection ? 'endnote' : 'footnote');

  return { isNote: true, noteId, noteType };
}

export function findReferencedNoteIdsInText(text: string, knownIds: Set<string>): string[] {
  if (!text) return [];
  const found: string[] = [];
  const add = (id: string) => {
    if (!found.includes(id)) found.push(id);
  };

  // Skip fenced code / gloss blocks & inline code spans
  const segments = text.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  for (let i = 0; i < segments.length; i += 2) {
    const seg = segments[i];
    // 1. Standard Markdown footnote refs `[^1]` or `[^e1]`
    for (const m of seg.matchAll(/\[\^([A-Za-z0-9_*†‡-]+)\](?!:)/g)) {
      add(m[1]);
    }
    // 2. Bare caret superscripts `^19`, `^e1` (common in Gemini PDF translations)
    for (const m of seg.matchAll(/(?<!\[)\^([A-Za-z]?\d{1,3})\b/g)) {
      if (knownIds.size === 0 || knownIds.has(m[1])) add(m[1]);
    }
    if (knownIds.size > 0) {
      // 3. Bracketed numeric refs `[1]`
      for (const m of seg.matchAll(/(?<!\[)\[(\d{1,3})\](?![(:])/g)) {
        if (knownIds.has(m[1])) add(m[1]);
      }
      // 4. Unicode superscripts `¹²`
      for (const m of seg.matchAll(/[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}/g)) {
        const ascii = Array.from(m[0])
          .map((ch) => SUPERSCRIPT_MAP[ch] ?? '')
          .join('');
        if (ascii && knownIds.has(ascii)) add(ascii);
      }
      // 5. Circled numbers `①②`
      for (const m of seg.matchAll(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g)) {
        const ascii = CIRCLED_NUM_MAP[m[0]];
        if (ascii && knownIds.has(ascii)) add(ascii);
        else if (ascii && knownIds.has(`e${ascii}`)) add(`e${ascii}`);
      }
      // 6. Bare punctuation-attached PDF footnote digits (`.1`, `。1`, `”2`, `」2`, `,3`, `，3`, `）16`, `1302,8`)
      for (const m of seg.matchAll(BARE_PUNCT_FOOTNOTE_RE)) {
        const num = m[1];
        const idx = m.index ?? -1;
        if (idx >= 0 && isSafeBareFootnoteMatch(seg, idx, idx + num.length, num, knownIds)) {
          add(num);
        }
      }
    }
  }
  return found;
}

export const FALLBACK_SETTINGS: AppSettings = {
  defaultModel: 'gemini-4-neon',
  translationModel: 'gemini-4-neon',
  defaultThinkingLevel: 'low',
  adaptiveThinking: true,
  ecoTokenMode: true,
  theme: 'obsidian',
  layout: 'vertical',
  fontSize: 17,
  lineHeight: 1.85,
  customFonts: {
    latin: "'Gentium Plus', 'Cormorant Garamond', Georgia, serif",
    cjk: "'Noto Serif TC', 'Songti TC', 'PingFang TC', serif",
    tibetan: "'VyutpattiTibetan', 'Kailasa', 'QomolangmaUme', serif",
    devanagari: "'Tiro Devanagari Sanskrit', 'Noto Serif Devanagari', serif",
    tangut: "'TangutN4694', 'BabelStone Tangut', serif",
  },
};
