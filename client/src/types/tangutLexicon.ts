import type { GlossCorpusEntry } from "./corpusAndParallel";
import type {
  LiFanwenOcrEntry,
  TangutDictEntry,
} from '../../../shared/contracts/tangutLexiconContracts';

export type {
  HanScanPageRef,
  LiFanwenOcrEntry,
  TangutCatalogEntry,
  TangutCatalogMeta,
  TangutDictCompoundBlock,
  TangutDictEntry,
  TangutDictEntryExample,
  TangutDictExample,
  TangutDictRichDetail,
  TangutDictSense,
} from '../../../shared/contracts/tangutLexiconContracts';

export interface TangutDictMeta {
  available: boolean;
  hanHeads: number;
  hanWords: number;
  hanExamples: number;
  hanPagesAvailable?: boolean;
  hanPagesTotal?: number;
  liIndexKeys: number;
  liPagesAvailable: boolean;
  liPagesTotal: number;
  liOcrEntries?: number;
  liOcrExamples?: number;
  liOcrModel?: string;
  books: Array<{ name: string; count: number }>;
}

export interface CursiveOcrModelStatus {
  installed: boolean;
  version: string;
  baseModel: string;
  trainedAt?: string;
  uniqueCharacters: number;
  totalGlyphExamples: number;
  referencePlates?: Record<string, number>;
  loocvTop1?: number;
  loocvTop5?: number;
  loocvTop24?: number;
  baselineTop1?: number;
  baselineTop5?: number;
  printedHoldoutTop1?: number;
  sources?: string[];
  attribution?: string;
}

export interface VoxFiguraStatus {
  reachable: boolean;
  enabled: boolean;
  url: string;
  synthMode: 'neural' | 'physical';
  service?: string;
  neuralReady: boolean;
  physicalReady: boolean;
  ipa2TractLoaded?: boolean;
  tract2VoxLoaded?: boolean;
  latencyMs: number;
  error?: string;
  hint?: string;
}

export interface FlagrainModelStatus {
  installed: boolean;
  repoDir: string;
  pythonAvailable: boolean;
  activeModel: string;
  availableModels: string[];
  localCommit: string;
  localCommitDate: string;
  localCommitMessage: string;
  remoteCommit?: string;
  remoteCommitDate?: string;
  updateAvailable: boolean;
  lastCheckedAt?: string;
  lastUpdatedAt?: string;
  autoUpdateEnabled: boolean;
  fallbackWebUrl: string;
  lastError?: string;
  cursiveModel?: CursiveOcrModelStatus;
}

export type TangutImeMode = 'cangjie' | 'four_corner' | 'xhzd_no' | 'phonetic' | 'chinese' | 'auto';

export interface TangutImeCandidate {
  tangut: string;
  xhzdNo: string;
  fourCorner: string;
  matchedPrefix?: string;
  remainingCode?: string;
  cangjieCode?: string;
  nearMatch?: boolean;
  gongReading: string;
  gxReading: string;
  rhyme: string;
  glossSummary: string;
  englishGloss?: string;
  strokes: string;
  radical: string;
}

export interface TangutImeQueryResult {
  mode: TangutImeMode;
  resolvedMode: Exclude<TangutImeMode, 'auto'>;
  query: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  nearMatch?: boolean;
  nextKeys?: Record<string, number>;
  candidates: TangutImeCandidate[];
}

export interface TangutCangjieRootsResponse {
  version: string;
  source: string;
  count: number;
  chars: number;
  roots: Record<string, string[]>;
}

export interface TangutRadicalInfo {
  glyph: string;
  count: number;
  positions: Record<string, number>;
}

export interface TangutRadicalCharMatch {
  headword: string;
  gongReading: string;
  glossSummary: string;
  strokes: string;
  fourCorner: string;
  xhzdNo: string;
  radical: string;
  exampleCount: number;
}

export interface SimilarGlyphMatch {
  headword: string;
  score: number;
  reasons: string[];
  gongReading: string;
  glossSummary: string;
  strokes: string;
  fourCorner: string;
  xhzdNo: string;
  radical: string;
}

export interface ChineseMeaningMatch {
  headword: string;
  score: number;
  matchedGloss: string;
  gongReading: string;
  gxReading: string;
  fourCorner: string;
  xhzdNo: string;
  strokes: string;
  radical: string;
  liEnglishGloss: string;
  exampleCount: number;
}

export interface TangutLexiconLookupResult {
  query: string;
  fuzzy: boolean;
  dictAvailable: boolean;
  liPagesAvailable: boolean;
  hanPagesAvailable?: boolean;
  directLiPages: Array<{ key: string; pageId: string }>;
  directHanPages?: Array<{ key: string; pageId: string; label: string }>;
  entries: TangutDictEntry[];
  liEntries?: LiFanwenOcrEntry[];
  relatedCompounds: TangutDictEntry[];
  grammarRules: GrammarRuleEntry[];
  corpusTrustedTotal: number;
  corpusTrustedExamples: GlossCorpusEntry[];
  corpusDraftTotal: number;
  corpusDraftExamples: GlossCorpusEntry[];
  corpusGlossDistribution: Array<{ glc: string; count: number }>;
}

export interface GrammarRuleEntry {
  id: string;
  language: 'tangut' | 'tibetan' | 'sanskrit';
  category: string;
  title: string;
  patterns?: string[];
  core?: boolean;
  rule: string;
  glossTag?: string;
  source?: string;
}

export interface GrammarKbRecord {
  version: string;
  updatedAt: string;
  sources: Array<{
    id: string;
    language: 'tangut' | 'tibetan' | 'sanskrit';
    title: string;
    author?: string;
    importedAt: string;
    ruleCount: number;
  }>;
  rules: GrammarRuleEntry[];
}
