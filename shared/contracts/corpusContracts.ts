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

export type ParallelLang =
  | 'tangut'
  | 'tibetan'
  | 'chinese'
  | 'sanskrit'
  | 'uyghur'
  | 'english'
  | 'other';

export interface ParallelWitness {
  lang: ParallelLang;
  label: string;
  text: string;
  glossMarkdown?: string;
  translation?: string;
}

export interface LeipzigSentence {
  num?: string;
  ex: string;
  tokens: Array<{ gla: string; glb: string; glc: string }>;
  ft: string;
}
