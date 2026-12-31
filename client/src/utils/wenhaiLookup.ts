export interface WenhaiRhyme {
  id: string;
  num: number;
  headword: string;
  startPage: string;
  startCol: number;
  startPos: number;
  startRef: string;
  note: string;
  count: number;
}

export interface WenhaiMixedClass {
  id: string;
  tone: number;
  toneZh: string;
  toneEn: string;
  initial: string;
  nameZh: string;
  nameEn: string;
  startPage: string;
  startCol: number;
  startPos: number;
  startRef: string;
  count: number;
}

export interface WenhaiEntry {
  char: string;
  ucode: string;
  lfw: number;
  lfwFormatted: string;
  ref: string;
  page: string;
  vol: 'L' | 'M';
  folio: string;
  half: '1' | '2';
  letter: 'A' | 'B';
  col: number;
  pos: number;
  sectionId: string;
  altRef?: string;
  altSectionId?: string;
}

export interface WenhaiPageItem {
  entry: WenhaiEntry;
  ref: string;
  col: number;
  pos: number;
  isAlt: boolean;
}

export interface WenhaiIndexMeta {
  title: string;
  entryCount: number;
  folioCount: number;
  levelFolioCount: number;
  mixedFolioCount: number;
  levelRhymeCount: number;
  mixedClassCount: number;
  imageBaseUrl: string;
  sourceUrl: string;
  lookupUrl: string;
  attribution: string;
}

export interface WenhaiStore {
  meta: WenhaiIndexMeta;
  rhymes: WenhaiRhyme[];
  mixed: WenhaiMixedClass[];
  pages: string[];
  pageIndexMap: Map<string, number>;
  entries: WenhaiEntry[];
  byChar: Map<string, WenhaiEntry>;
  byLfw: Map<number, WenhaiEntry>;
  byRef: Map<string, { entry: WenhaiEntry; ref: string; page: string; col: number; pos: number; sectionId: string }>;
  byPage: Map<string, WenhaiPageItem[]>;
  bySection: Map<string, WenhaiEntry[]>;
  rhymeMap: Map<string, WenhaiRhyme>;
  mixedMap: Map<string, WenhaiMixedClass>;
}

export interface WenhaiResolvedSelection {
  page: string;
  col: number | null;
  pos: number | null;
  ref: string;
  entry: WenhaiEntry | null;
  sectionId: string | null;
  isAltRef: boolean;
}

export interface WenhaiQueryResult {
  ok: boolean;
  selection?: WenhaiResolvedSelection;
  errorZh?: string;
  errorEn?: string;
}

export function formatLfw(lfw: number): string {
  return `L${String(lfw).padStart(4, '0')}`;
}

export function formatPageDisplay(page: string): {
  vol: 'L' | 'M';
  folio: string;
  half: '1' | '2';
  letter: 'A' | 'B';
  code: string;
  volZh: string;
  volEn: string;
  sideZh: string;
  sideEn: string;
} {
  const vol = (page[0] === 'M' ? 'M' : 'L') as 'L' | 'M';
  const folio = page.slice(1, 3);
  const half = (page[4] === '2' ? '2' : '1') as '1' | '2';
  const letter = half === '1' ? 'A' : 'B';
  return {
    vol,
    folio,
    half,
    letter,
    code: `${vol}${folio}${letter}`,
    volZh: vol === 'L' ? '《文海·平聲》' : '《文海·雜類》',
    volEn: vol === 'L' ? 'Wenhai Level Tone' : 'Wenhai Mixed Category',
    sideZh: half === '1' ? '正面 (A)' : '背面 (B)',
    sideEn: half === '1' ? 'Recto (A)' : 'Verso (B)',
  };
}

export function extractTangutChars(text: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const ch of Array.from(text)) {
    const cp = ch.codePointAt(0) || 0;
    if ((cp >= 0x17000 && cp <= 0x187ff) || (cp >= 0x18d00 && cp <= 0x18d8f)) {
      if (!seen.has(ch)) {
        seen.add(ch);
        out.push(ch);
      }
    }
  }
  return out;
}

export function lookupWenhaiByChar(store: WenhaiStore, raw: string): WenhaiQueryResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, errorZh: '請輸入一個 Unicode 西夏字（或 U+17000 碼位）', errorEn: 'Enter a Unicode Tangut ideograph (or U+17000).' };
  }
  const hexMatch = trimmed.match(/^(?:U\+)?(1[78][0-9A-Fa-f]{3})$/i);
  let targetChar: string;
  if (hexMatch) {
    targetChar = String.fromCodePoint(Number.parseInt(hexMatch[1], 16));
  } else {
    const chars = extractTangutChars(trimmed);
    if (chars.length === 0) {
      return {
        ok: false,
        errorZh: `「${trimmed}」不是 Unicode 西夏文字（U+17000–U+187FF / U+18D00–U+18D8F）。`,
        errorEn: `"${trimmed}" is not a Unicode Tangut ideograph.`,
      };
    }
    targetChar = chars[0];
  }
  const entry = store.byChar.get(targetChar);
  if (!entry) {
    const cpHex = (targetChar.codePointAt(0) || 0).toString(16).toUpperCase();
    return {
      ok: false,
      errorZh: `現存《文海》（平聲卷及雜類卷）未收錄「${targetChar}」（U+${cpHex}）；此字多屬已佚之《文海·上聲》卷或未見於現存葉片。`,
      errorEn: `"${targetChar}" (U+${cpHex}) is not attested in the extant Wenhai (Level Tone & Mixed Category); it likely belonged to the lost Rising Tone volume.`,
    };
  }
  return {
    ok: true,
    selection: { page: entry.page, col: entry.col, pos: entry.pos, ref: entry.ref, entry, sectionId: entry.sectionId, isAltRef: false },
  };
}

export function lookupWenhaiByLfw(store: WenhaiStore, raw: string): WenhaiQueryResult {
  const cleaned = raw.trim().replace(/^[Ll]/, '');
  if (!/^\d+$/.test(cleaned)) {
    return {
      ok: false,
      errorZh: '請輸入李範文（2008）編號，範圍 1–6074（如 8、0008 或 L0008）。',
      errorEn: 'Enter a Li Fanwen (2008) index between 1 and 6074 (e.g. 8, 0008, or L0008).',
    };
  }
  const num = Number.parseInt(cleaned, 10);
  if (num < 1 || num > 6074) {
    return { ok: false, errorZh: `李範文編號 ${num} 超出範圍（1–6074）。`, errorEn: `Li Fanwen number ${num} is out of range (1–6074).` };
  }
  const entry = store.byLfw.get(num);
  if (!entry) {
    return {
      ok: false,
      errorZh: `李範文編號 ${formatLfw(num)} 未見於現存《文海》（多屬已佚上聲卷或殘缺葉片）。`,
      errorEn: `${formatLfw(num)} has no entry in the extant Wenhai volumes.`,
    };
  }
  return {
    ok: true,
    selection: { page: entry.page, col: entry.col, pos: entry.pos, ref: entry.ref, entry, sectionId: entry.sectionId, isAltRef: false },
  };
}

export function lookupWenhaiByRef(store: WenhaiStore, raw: string): WenhaiQueryResult {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) {
    return {
      ok: false,
      errorZh: '請輸入《文海》頁欄號（如 L56.161、平56.161、M10.131、雜10.131、L56.1 或 L56A）。',
      errorEn: 'Enter a Wenhai reference (e.g. L56.161, P56.161, M10.131, Z10.131, L56.1, or L56A).',
    };
  }
  const head = trimmed[0].toUpperCase();
  let vol: 'L' | 'M' | null = null;
  if (head === 'L' || head === 'P' || trimmed[0] === '平') vol = 'L';
  else if (head === 'M' || head === 'Z' || trimmed[0] === '雜' || trimmed[0] === '杂') vol = 'M';
  if (!vol) {
    return {
      ok: false,
      errorZh: '《文海》索引前綴須為 L / P / 平（平聲）或 M / Z / 雜（雜類）。',
      errorEn: 'Prefix must be L / P / 平 (Level Tone) or M / Z / 雜 (Mixed Category).',
    };
  }

  const rest = trimmed.slice(1).toUpperCase();
  let folioNum: string;
  let half: string;
  let colStr = '';
  let posStr = '';
  const abMatch = rest.match(/^(\d{1,2})([AB])$/);
  const dotMatch = rest.match(/^(\d{1,2})\.([12])([1-7])?([0-4])?$/);
  if (abMatch) {
    folioNum = abMatch[1].padStart(2, '0');
    half = abMatch[2] === 'A' ? '1' : '2';
  } else if (dotMatch) {
    folioNum = dotMatch[1].padStart(2, '0');
    half = dotMatch[2];
    colStr = dotMatch[3] || '';
    posStr = dotMatch[4] || '';
  } else {
    return {
      ok: false,
      errorZh: `《文海》編號格式無效：「${trimmed}」。範例：L56.161、L56.16、L56.1、L56A、M10.131。`,
      errorEn: `Invalid Wenhai reference format: "${trimmed}". Examples: L56.161, L56.16, L56.1, L56A, M10.131.`,
    };
  }

  const page = `${vol}${folioNum}.${half}`;
  if (!store.pageIndexMap.has(page)) {
    const info = formatPageDisplay(page);
    return {
      ok: false,
      errorZh: `${info.volZh}第 ${info.folio}${info.letter} 葉（${page}）現已殘佚不存。`,
      errorEn: `${info.volEn} folio ${info.folio}${info.letter} (${page}) does not survive.`,
    };
  }
  if (colStr && posStr) {
    const fullRef = `${page}${colStr}${posStr}`;
    const hit = store.byRef.get(fullRef);
    if (!hit) {
      return {
        ok: false,
        errorZh: `查無《文海》條目「${fullRef}」（該葉存世，但此欄此位無收字）。`,
        errorEn: `Wenhai entry "${fullRef}" not found on this extant folio.`,
      };
    }
    return {
      ok: true,
      selection: {
        page: hit.page, col: hit.col, pos: hit.pos, ref: hit.ref,
        entry: hit.entry, sectionId: hit.sectionId, isAltRef: hit.ref !== hit.entry.ref,
      },
    };
  }
  return {
    ok: true,
    selection: {
      page, col: colStr ? Number.parseInt(colStr, 10) : null, pos: null,
      ref: colStr ? `${page}${colStr}` : page, entry: null, sectionId: null, isAltRef: false,
    },
  };
}
