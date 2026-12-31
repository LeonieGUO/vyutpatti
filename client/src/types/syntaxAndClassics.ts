export type {
  ConlluToken,
  ConlluSentence,
  UdTreebankMeta,
  WordOrderMetric,
  TreebankStats,
  AncientBookColumn,
  AncientBookFolio,
  AncientBookLayoutConfig,
  AncientBookEdition,
  AncientBookSummary,
  ManuscriptPlateEntry,
  ManuscriptPlateManifest,
  CollationManuscriptSummary,
} from '../../../shared/contracts/syntaxAndClassicsContracts';
import type {
  ConlluSentence,
  TreebankStats,
} from '../../../shared/contracts/syntaxAndClassicsContracts';

export interface GrewSearchMatch extends ConlluSentence {
  matchedBindings: Array<Record<string, number>>;
  highlightedTokenIds: Record<number, string>;
}

export interface GrewSearchResponse {
  treebankId: string;
  queryMode: 'grew' | 'filter';
  query: string;
  totalSentencesScanned: number;
  matchedSentenceCount: number;
  totalMatchInstances: number;
  orderSummary?: {
    depBeforeHead: number;
    headBeforeDep: number;
    depBeforeHeadPct: number;
  };
  matches: GrewSearchMatch[];
  parseError?: string;
}

export interface UdCompareResponse {
  a: TreebankStats;
  b: TreebankStats;
  uposDiff: Array<{
    tag: string;
    countA: number;
    pctA: number;
    countB: number;
    pctB: number;
    deltaPct: number;
  }>;
  deprelDiff: Array<{
    tag: string;
    countA: number;
    pctA: number;
    countB: number;
    pctB: number;
    deltaPct: number;
  }>;
}

export interface UdCrossLinguisticResponse {
  treebanks: TreebankStats[];
  metrics: Array<{ key: string; label: string; featureName: string }>;
}
