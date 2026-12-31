export type TutorMode =
  | 'quick'
  | 'etymology'
  | 'deep_seminar'
  | 'gloss'
  | 'sourcing';

export type DomainFocus = 'buddhist_philology' | 'linguistics' | 'general';

export type ParagraphKind =
  | 'heading'
  | 'paragraph'
  | 'blockquote'
  | 'gloss'
  | 'footnote'
  | 'list';

export interface ParagraphItem {
  id: string;
  index: number;
  kind: ParagraphKind;
  headingLevel?: number;
  source: string;
  translation: string;
  bookmarked?: boolean;
  userNote?: string;
  userNoteUpdatedAt?: string;
  tags?: string[];
  glossMarkdown?: string;
  glossVerified?: boolean;
  glossVerifiedAt?: string;
  pageRange?: string;
  noteId?: string;
  noteType?: 'footnote' | 'endnote';
}

export interface FootnoteEntry {
  paragraphId: string;
  paragraphIndex: number;
  noteId: string;
  noteType: 'footnote' | 'endnote';
  source: string;
  translation: string;
  pageRange?: string;
  referencedByParaIds: string[];
  referencedByParaIndices: number[];
}

export type GlossLang = 'auto' | 'tibetan' | 'sanskrit' | 'tangut';

export type TangutOcrEngineMode = 'dual' | 'vyutpatti' | 'mixocr';

export interface DualCollateBilmCandidate {
  char: string;
  prob: number;
}

export interface DualCollateToken {
  index: number;
  charA: string;
  charB: string;
  status: 'agree' | 'diff' | 'only_a' | 'only_b';
  selected: string;
  bilmCandidates: DualCollateBilmCandidate[];
  glyphCropDataUrl?: string;
}

export interface DualCollateLine {
  page: number;
  lineIndex: number;
  vertical: boolean;
  bbox: [number, number, number, number];
  pageWidth?: number;
  pageHeight?: number;
  textA: string;
  textB: string;
  cropDataUrl: string;
  tokens: DualCollateToken[];
}

export interface DualCollateResult {
  mode: TangutOcrEngineMode;
  dualActive: boolean;
  engine: string;
  engineAName: string;
  engineBName: string;
  mixocrAvailable: boolean;
  text: string;
  textA: string;
  textB: string;
  summary: {
    lineCount: number;
    totalChars: number;
    agreeChars: number;
    diffChars: number;
    agreementRate: number;
    seconds: number;
  };
  lines: DualCollateLine[];
}

export interface GlossCapabilities {
  vakbodAvailable: boolean;
  hasDharmamitraOcr: boolean;
  hasTangutOcr: boolean;
  hasTangutLocalDb: boolean;
}

export interface LeipzigGlossResult {
  markdown: string;
  sentences: Array<{
    num?: string;
    ex: string;
    tokens: Array<{ gla: string; glb: string; glc: string }>;
    ft: string;
  }>;
  syntaxNote?: string;
  detectedScript: string;
  engineUsed?: 'cache' | 'direct-paste' | 'local-tangut-glosser' | 'gemini-cli' | 'agy-cli' | 'gemini-api' | 'openai-compat';
  tokenUsage: {
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
    totalTokens: number;
  };
}

export interface StandaloneNote {
  id: string;
  title: string;
  content: string;
  tags: string[];
  linkedDocId?: string;
  linkedDocTitle?: string;
  linkedParagraphId?: string;
  linkedParagraphIndex?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ParagraphNoteSummary {
  docId: string;
  docTitle: string;
  paragraphId: string;
  paragraphIndex: number;
  source: string;
  translation: string;
  bookmarked: boolean;
  userNote: string;
  tags: string[];
  geminiReplyCount: number;
  geminiPreview?: string;
  updatedAt: string;
}

export interface NotesHubResponse {
  paragraphNotes: ParagraphNoteSummary[];
  standaloneNotes: StandaloneNote[];
  counts: {
    total: number;
    userNotes: number;
    bookmarks: number;
    geminiNotes: number;
    standalone: number;
  };
}

export interface PdfInfo {
  filename: string;
  totalPages: number;
  translatedUntilPage: number;
  pagesPerBatch: number;
}

export interface TextQueueInfo {
  remainingSections?: string[];
  remainingCount?: number;
  totalSections: number;
  translatedSections: number;
}

export interface BookmarkLink {
  id: string;
  title: string;
  url: string;
  note?: string;
  createdAt: string;
}

export interface FolderRecord {
  id: string;
  name: string;
  parentId?: string;
  links: BookmarkLink[];
  createdAt: string;
}

export interface TagRecord {
  id: string;
  name: string;
  starred?: boolean;
  color?: string;
  createdAt: string;
}

export const TAG_COLORS: Record<
  string,
  { label: string; bg: string; border: string; text: string }
> = {
  gold: {
    label: '古金',
    bg: 'rgba(231, 201, 138, 0.14)',
    border: 'rgba(231, 201, 138, 0.38)',
    text: '#e7c98a',
  },
  emerald: {
    label: '翡翠',
    bg: 'rgba(52, 211, 153, 0.13)',
    border: 'rgba(52, 211, 153, 0.35)',
    text: '#34d399',
  },
  indigo: {
    label: '靛藍',
    bg: 'rgba(129, 140, 248, 0.15)',
    border: 'rgba(129, 140, 248, 0.38)',
    text: '#a5b4fc',
  },
  teal: {
    label: '青黛',
    bg: 'rgba(45, 212, 191, 0.13)',
    border: 'rgba(45, 212, 191, 0.35)',
    text: '#5eead4',
  },
  crimson: {
    label: '硃砂',
    bg: 'rgba(248, 113, 113, 0.14)',
    border: 'rgba(248, 113, 113, 0.36)',
    text: '#fca5a5',
  },
  plum: {
    label: '紫檀',
    bg: 'rgba(192, 132, 252, 0.14)',
    border: 'rgba(192, 132, 252, 0.36)',
    text: '#d8b4fe',
  },
};

export function getTagStyle(color?: string) {
  return TAG_COLORS[color || 'gold'] || TAG_COLORS.gold;
}
