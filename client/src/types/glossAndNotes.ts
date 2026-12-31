import type { StandaloneNote } from '../../../shared/contracts/readerAndNotesContracts';

export type {
  BookmarkLink,
  ClientTextQueueInfo as TextQueueInfo,
  DomainFocus,
  FolderRecord,
  ParagraphItem,
  ParagraphKind,
  PdfInfo,
  StandaloneNote,
  TagRecord,
  TutorMode,
} from '../../../shared/contracts/readerAndNotesContracts';

export type {
  DualCollateBilmCandidate,
  DualCollateLine,
  DualCollateResult,
  DualCollateSummary,
  DualCollateToken,
  TangutOcrEngineMode,
} from '../../../shared/contracts/ocrAndTelemetryContracts';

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
