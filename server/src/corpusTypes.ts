export type {
  CorpusVerificationStatus,
  InterpretationStance,
  CorpusInterpretation,
  ParallelLang,
  ParallelWitness,
  LeipzigSentence,
} from '../../shared/dist/contracts/corpusContracts.js';
import type {
  CorpusInterpretation,
  CorpusVerificationStatus,
  LeipzigSentence,
  ParallelWitness,
} from '../../shared/dist/contracts/corpusContracts.js';

export interface GlossCacheEntry {
  key: string;
  lang: string;
  sourceDoc?: string;
  status?: CorpusVerificationStatus;
  engine?: string;
  verifiedAt?: string;
  reviewerNote?: string;
  interpretations?: CorpusInterpretation[];
  parallels?: ParallelWitness[];
  textSnippet: string;
  markdown: string;
  sentences: LeipzigSentence[];
  syntaxNote?: string;
  detectedScript: string;
  createdAt?: string;
  updatedAt: string;
}
