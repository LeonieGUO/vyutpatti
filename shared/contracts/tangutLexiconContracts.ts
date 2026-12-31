import type { CorpusVerificationStatus } from './corpusContracts.js';

export interface HanScanPageRef {
  pageId: string;
  label: string;
}

export interface TangutDictEntryExample {
  et: string;
  ez: string;
  citation: string;
  book: string;
  glossedKey?: string;
  glossedStatus?: CorpusVerificationStatus;
  glossedMarkdown?: string;
  glossedEngine?: string;
}

export interface TangutDictExample {
  id: number;
  dictSource?: 'han' | 'li';
  pageId?: string;
  exTangut: string;
  exChinese: string;
  citation: string;
  citationBook: string;
  headwords: string[];
  glossContext: string;
  glossedKey?: string;
  glossedStatus?: CorpusVerificationStatus;
  glossedMarkdown?: string;
  glossedEngine?: string;
}

export interface LiFanwenOcrEntry {
  id: number;
  headword: string;
  liNumber: string;
  fourCorner: string;
  pageId: string;
  phonLine: string;
  englishGloss: string;
  chineseGloss: string;
  examples: TangutDictEntryExample[];
  rawOcrText: string;
  ocrModel: string;
}

export interface TangutDictSense {
  num: string;
  text: string;
  examples: TangutDictEntryExample[];
}

export interface TangutDictCompoundBlock {
  headword: string;
  reading: string;
  gongReading: string;
  senses: TangutDictSense[];
}

export interface TangutDictRichDetail {
  verifyBadges?: string[];
  initialClass?: string;
  radical?: string;
  senses?: TangutDictSense[];
  compounds?: TangutDictCompoundBlock[];
  continuationNotes?: string[];
  editorNotes?: string[];
  scanSegmentSummary?: string;
  sourceFooters?: string[];
}

export interface TangutDictEntry {
  id: number;
  headword: string;
  entryType: 'head' | 'word';
  reading: string;
  gongReading: string;
  rhyme: string;
  klsCode: string;
  fourCorner: string;
  strokes: string;
  chineseTrans: string;
  glossSummary: string;
  shapeNote: string;
  phonNote: string;
  sourcePage: string;
  exampleCount: number;
  examples: TangutDictEntryExample[];
  richDetail?: TangutDictRichDetail;
  liPages: string[];
  hanPages?: HanScanPageRef[];
}

export interface TangutCatalogMeta {
  available: boolean;
  title: string;
  editor: string;
  academiaUrl: string;
  totalPages: number;
  totalEntries: number;
  zhangEntries?: number;
  sources?: Array<{ id: string; count: number }>;
  collections: Array<{ name: string; count: number; startPage: number; source?: string }>;
}

export interface TangutCatalogEntry {
  id: number;
  catalogSource?: string;
  collection: string;
  section: string;
  callNumber: string;
  title: string;
  tangutTitle?: string;
  volumePage: string;
  catalogPage: number;
  pdfPage: number;
  crossRefs?: string;
  description?: string;
  externalUrl?: string;
  idpUrl?: string;
  eapUrl?: string;
}

export type BuddhistVerificationStatus = 'verified' | 'scholarly' | 'draft';

export interface BuddhistProvenanceItem {
  kind: 'document' | 'parallel_edition' | 'ancient_book' | 'gloss_corpus' | 'glossary_md' | 'manual';
  label: string;
  ref?: string;
  shelfmark?: string;
  docId?: string;
  paragraphId?: string;
  paragraphIndex?: number;
  status?: 'verified' | 'imported' | 'draft';
  localOnly: true;
}

export interface BuddhistFreqBreakdown {
  totalLocalHits: number;
  verifiedGlossHits: number;
  importedGlossHits: number;
  draftGlossHits: number;
  documentHits: number;
  parallelHits: number;
  ancientBookHits: number;
  glossaryMdHits: number;
  topSources: Array<{ label: string; count: number }>;
}

export interface BuddhistPrivateExample {
  tangut: string;
  chinese: string;
  tibetan?: string;
  source: string;
  ref?: string;
  status: 'verified' | 'imported' | 'draft';
  docId?: string;
  paragraphId?: string;
  localOnly: true;
}

export interface BuddhistPrivateOverlayEntry {
  status: BuddhistVerificationStatus;
  statusSource: 'manual' | 'auto';
  provenance: BuddhistProvenanceItem[];
  freqBreakdown: BuddhistFreqBreakdown;
  privateExamples: BuddhistPrivateExample[];
  manualNote?: string;
  manualRef?: string;
  updatedAt?: string;
}

export interface BuddhistPrivateOverlayFile {
  version: number;
  builtAt: string;
  totalHeadwords: number;
  countsByStatus: { verified: number; scholarly: number; draft: number };
  withProvenance: number;
  withPrivateExamples: number;
  withAnyExample: number;
  freqBasisZh: string;
  freqBasisEn: string;
  entries: Record<string, BuddhistPrivateOverlayEntry>;
}

export type VerbVerificationStatus = BuddhistVerificationStatus;
export type VerbProvenanceItem = BuddhistProvenanceItem;
export type VerbPrivateExample = BuddhistPrivateExample;

export interface VerbFreqBreakdown extends BuddhistFreqBreakdown {
  stemAHits: number;
  stemBHits: number;
}

export interface VerbPrivateOverlayEntry {
  status: VerbVerificationStatus;
  statusSource: 'manual' | 'auto';
  provenance: VerbProvenanceItem[];
  freqBreakdown: VerbFreqBreakdown;
  privateExamples: VerbPrivateExample[];
  manualNote?: string;
  manualRef?: string;
  updatedAt?: string;
}

export interface VerbPrivateOverlayFile {
  version: number;
  builtAt: string;
  totalVerbs: number;
  countsByStatus: { verified: number; scholarly: number; draft: number };
  withProvenance: number;
  withPrivateExamples: number;
  withAnyExample: number;
  freqBasisZh: string;
  freqBasisEn: string;
  entries: Record<string, VerbPrivateOverlayEntry>;
}
