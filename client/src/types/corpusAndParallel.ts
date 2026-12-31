export type CorpusVerificationStatus = 'verified' | 'imported' | 'draft';

export type InterpretationStance = 'consensus' | 'alternative' | 'critique' | 'personal';

export interface CorpusInterpretation {
  id: string;
  scholar: string;
  citation?: string;
  targetForm?: string;
  reading?: string;
  stance: InterpretationStance;
  commentary: string;
  createdAt: string;
}

export type ParallelLang = 'tangut' | 'tibetan' | 'chinese' | 'sanskrit' | 'uyghur' | 'english' | 'other';

export interface ParallelWitness {
  lang: ParallelLang;
  label: string;
  text: string;
  glossMarkdown?: string;
  translation?: string;
}

export interface ParallelEditionUnit {
  id: string;
  index: number;
  section?: string;
  witnesses: ParallelWitness[];
  notes?: string[];
  languages: ParallelLang[];
}

export interface ParallelEditionSummary {
  id: string;
  title: string;
  subtitle?: string;
  languages: ParallelLang[];
  citation?: string;
  description?: string;
  curator?: string;
  updatedAt: string;
  unitCount: number;
  collatedUnitCount: number;
  trilingualUnitCount: number;
  appendixCount: number;
}

export interface ParallelEditionDetailResponse {
  edition: ParallelEditionSummary;
  sections: Array<{ name: string; count: number }>;
  totalMatched: number;
  units: ParallelEditionUnit[];
  referenceAppendices: Array<{
    id: string;
    title: string;
    language: ParallelLang;
    citation?: string;
    content: string;
  }>;
}

export interface GlossCorpusEntry {
  key: string;
  lang: string;
  sourceDoc?: string;
  status: CorpusVerificationStatus;
  engine?: string;
  verifiedAt?: string;
  reviewerNote?: string;
  interpretations?: CorpusInterpretation[];
  parallels?: ParallelWitness[];
  textSnippet: string;
  markdown: string;
  sentences: Array<{
    num?: string;
    ex: string;
    tokens: Array<{ gla: string; glb: string; glc: string }>;
    ft: string;
  }>;
  syntaxNote?: string;
  detectedScript: string;
  createdAt?: string;
  updatedAt: string;
}

export interface GlossCorpusResponse {
  totalEntries: number;
  totalSentences: number;
  filteredEntries: number;
  apparatusCount?: number;
  parallelCount?: number;
  statusCounts: {
    all: number;
    verified: number;
    imported: number;
    draft: number;
  };
  sources: Array<{
    name: string;
    count: number;
    verifiedCount?: number;
    importedCount?: number;
    draftCount?: number;
  }>;
  entries: GlossCorpusEntry[];
  storageEngine?: 'sqlite-fts5' | 'memory-index';
}

export interface ActiveReviewQueueItem {
  entry: GlossCorpusEntry;
  priorityScore: number;
  reasons: string[];
  ambiguousParticles: string[];
  legacyTags: string[];
  hasGluedAffix: boolean;
  hasUncertainToken: boolean;
  yuejiNormalizedMarkdown: string;
  changedByYuejiNorm: boolean;
}

export interface ActiveReviewQueueResponse {
  standard: string;
  verifiedCount: number;
  importedCount: number;
  draftCount: number;
  nextMilestone: number;
  totalCandidates: number;
  items: ActiveReviewQueueItem[];
  storageEngine?: 'sqlite-fts5' | 'memory-index';
}

export interface MorphemeConcordanceItem {
  headword: string;
  totalOccurrences: number;
  verifiedOccurrences: number;
  sourceCount: number;
  readings: Array<{ glb: string; count: number }>;
  glossDistribution: Array<{ glc: string; count: number }>;
  sources: Array<{
    name: string;
    count: number;
    verifiedCount?: number;
    importedCount?: number;
    draftCount?: number;
  }>;
  apparatusNotes: Array<{
    entryKey: string;
    sourceDoc: string;
    scholar: string;
    citation?: string;
    stance: InterpretationStance;
    reading?: string;
    commentary: string;
  }>;
  examples: Array<{
    entryKey: string;
    sourceDoc: string;
    status: CorpusVerificationStatus;
    ex: string;
    ft: string;
    glb: string;
    glc: string;
  }>;
}

export interface MorphemeConcordanceResponse {
  totalHeadwords: number;
  filteredHeadwords: number;
  totalTokensIndexed: number;
  items: MorphemeConcordanceItem[];
  storageEngine?: 'sqlite-fts5' | 'memory-index';
}
