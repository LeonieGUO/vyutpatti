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

export interface SearchableGlossEntry {
  textSnippet?: string;
  sourceDoc?: string;
  reviewerNote?: string;
  markdown?: string;
  interpretations?: Array<{
    scholar?: string;
    citation?: string;
    targetForm?: string;
    reading?: string;
    commentary?: string;
  }>;
  parallels?: Array<{
    label?: string;
    text?: string;
    translation?: string;
    glossMarkdown?: string;
  }>;
  sentences?: Array<{
    ex?: string;
    ft?: string;
    tokens?: Array<{ gla?: string; glb?: string; glc?: string }>;
  }>;
}

export function buildCorpusSearchBlob(e: SearchableGlossEntry): string {
  const parts: string[] = [
    e.textSnippet || '',
    e.sourceDoc || '',
    e.reviewerNote || '',
    e.markdown || '',
  ];
  for (const interp of e.interpretations || []) {
    if (interp.scholar) parts.push(interp.scholar);
    if (interp.citation) parts.push(interp.citation);
    if (interp.targetForm) parts.push(interp.targetForm);
    if (interp.reading) parts.push(interp.reading);
    if (interp.commentary) parts.push(interp.commentary);
  }
  for (const par of e.parallels || []) {
    if (par.label) parts.push(par.label);
    if (par.text) parts.push(par.text);
    if (par.translation) parts.push(par.translation);
    if (par.glossMarkdown) parts.push(par.glossMarkdown);
  }
  for (const s of e.sentences || []) {
    if (s.ex) parts.push(s.ex);
    if (s.ft) parts.push(s.ft);
    for (const t of s.tokens || []) {
      if (t.gla) parts.push(t.gla);
      if (t.glb) parts.push(t.glb);
      if (t.glc) parts.push(t.glc);
    }
  }
  return parts.join(' ');
}
