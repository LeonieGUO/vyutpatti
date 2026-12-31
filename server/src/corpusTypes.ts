export type CorpusVerificationStatus = 'verified' | 'imported' | 'draft';

export type InterpretationStance = 'consensus' | 'alternative' | 'critique' | 'personal';

export interface CorpusInterpretation {
  id: string;
  /** Scholar name (e.g. "Guillaume Jacques (向柏霖)", "Mathieu Beaudoin", "個人按語") */
  scholar: string;
  /** Bibliographic citation / folio / page / footnote (HMST-friendly) */
  citation?: string;
  /** Specific Tangut/Tibetan/Sanskrit word or morpheme under discussion */
  targetForm?: string;
  /** Proposed phonological reconstruction, gloss, or syntactic analysis */
  reading?: string;
  /** Epistemic stance in the Forschungsgeschichte */
  stance: InterpretationStance;
  /** Core argument, critique, or textual evidence */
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

export interface LeipzigSentence {
  num?: string;
  ex: string;
  tokens: Array<{ gla: string; glb: string; glc: string }>;
  ft: string;
}

export interface GlossCacheEntry {
  key: string;
  lang: string;
  sourceDoc?: string;
  /** Philological curation status:
   * - 'verified': human-verified gold gloss (highest priority for Prompt hints & model training)
   * - 'imported': imported from curated scholarly monographs/grammars/UD treebanks
   * - 'draft': unverified AI gloss (strictly quarantined from Prompt hints & model training)
   */
  status?: CorpusVerificationStatus;
  /** Model/engine provenance (e.g. 'local-tangut-glosser', 'gemini-4-neon', 'manual') */
  engine?: string;
  /** Timestamp when human reviewer marked this entry verified */
  verifiedAt?: string;
  /** Optional scholarly apparatus note / commentary */
  reviewerNote?: string;
  /** Structured multi-scholar philological apparatus / competing interpretations */
  interpretations?: CorpusInterpretation[];
  /** Parallel textual witnesses in other languages (e.g., Tangut ↔ Tibetan ↔ Chinese collation) */
  parallels?: ParallelWitness[];
  textSnippet: string;
  markdown: string;
  sentences: LeipzigSentence[];
  syntaxNote?: string;
  detectedScript: string;
  createdAt?: string;
  updatedAt: string;
}
