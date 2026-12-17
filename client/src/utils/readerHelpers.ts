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
    const numLead = (srcTrim || zhTrim).match(
      /^(?:\[(\d+)\]|(\d+)[.)：:]|\^(\d+)|(?:Note|Fn\.?|註|注)\s*(\d+)[:.：]?)\s+/i,
    );
    noteId = numLead?.[1] || numLead?.[2] || numLead?.[3] || numLead?.[4] || String(fallbackSeq);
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

  for (const m of text.matchAll(/\[\^([A-Za-z0-9_*†‡-]+)\](?!:)/g)) {
    add(m[1]);
  }
  if (knownIds.size > 0) {
    for (const m of text.matchAll(/(?<!\[)\[(\d{1,3})\](?![(:])/g)) {
      if (knownIds.has(m[1])) add(m[1]);
    }
    for (const m of text.matchAll(/[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}/g)) {
      const ascii = Array.from(m[0])
        .map((ch) => SUPERSCRIPT_MAP[ch] ?? '')
        .join('');
      if (ascii && knownIds.has(ascii)) add(ascii);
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
