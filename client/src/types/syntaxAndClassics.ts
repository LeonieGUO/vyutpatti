export interface ConlluToken {
  id: number;
  form: string;
  lemma: string;
  upos: string;
  xpos: string;
  feats: Record<string, string>;
  featsRaw: string;
  head: number;
  deprel: string;
  baseDeprel: string;
  deps: string;
  misc: Record<string, string>;
  miscRaw: string;
  gloss?: string;
  translit?: string;
}

export interface ConlluSentence {
  sentId: string;
  treebankId: string;
  subcorpus?: string;
  text: string;
  textLzh?: string;
  textEn?: string;
  textZh?: string;
  tokens: ConlluToken[];
  rawConllu: string;
}

export interface UdTreebankMeta {
  id: string;
  name: string;
  shortName: string;
  language: string;
  languageCode: string;
  family: string;
  description: string;
  source: 'builtin' | 'subcorpus' | 'custom';
  parentId?: string;
  sentenceCount: number;
  tokenCount: number;
}

export interface WordOrderMetric {
  key: string;
  label: string;
  shortLabel: string;
  leftLabel: string;
  rightLabel: string;
  leftCount: number;
  rightCount: number;
  total: number;
  leftPct: number;
  featurePct: number;
  featureName: string;
}

export interface TreebankStats {
  treebankId: string;
  name: string;
  shortName: string;
  language: string;
  family: string;
  sentenceCount: number;
  tokenCount: number;
  lexicalTokenCount: number;
  avgSentenceLength: number;
  meanDependencyDistance: number;
  headFinalRatio: number;
  nonProjectiveSentenceCount: number;
  nonProjectiveRatio: number;
  uposDistribution: Array<{ tag: string; count: number; pct: number }>;
  deprelDistribution: Array<{ tag: string; count: number; pct: number }>;
  wordOrder: WordOrderMetric[];
  topCaseMarkers: Array<{
    form: string;
    translit?: string;
    gloss?: string;
    count: number;
    pct: number;
  }>;
  topVerbFrames: Array<{
    frame: string;
    count: number;
    pct: number;
  }>;
}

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

export interface AncientBookColumn {
  id: string;
  kind: 'preface_title' | 'preface_line' | 'main_title' | 'couplet' | 'colophon';
  text: string;
  subText?: string;
  label?: string;
  folioRef?: string;
  entryKeys: string[];
}

export interface AncientBookFolio {
  folioNumber: number;
  folioLabel: string;
  section: string;
  rightHalf: AncientBookColumn[];
  leftHalf: AncientBookColumn[];
}

export interface AncientBookLayoutConfig {
  paperTheme: 'xuan_black' | 'xuan_red' | 'bamboo_green' | 'dark_gold';
  borderStyle: 'double_outer' | 'single' | 'left_right_double';
  fishtailStyle: 'double' | 'single' | 'white' | 'none';
  showGridLines: boolean;
  hasCenterSpine: boolean;
  banxinWidthPx: number;
  fontSizeRem: number;
  letterSpacingEm: number;
  colMinWidthPx: number;
  marginTopPx: number;
  marginBottomPx: number;
  lineMode: 'preserve_lines' | 'flow_wrap';
  punctuationMode: 'keep' | 'period_only' | 'strip' | 'floating';
  enableVrainMarkup: boolean;
  pageNumberStyle: 'chinese' | 'arabic';
  headerNote?: string;
}

export interface AncientBookEdition {
  id: string;
  title: string;
  tangutTitle?: string;
  runningTitle?: string;
  hasCenterSpine?: boolean;
  subtitle?: string;
  sourceDoc: string;
  citation?: string;
  description?: string;
  isCustom?: boolean;
  rawSourceText?: string;
  layoutConfig?: AncientBookLayoutConfig;
  coverImages?: {
    main: string;
    sub?: string;
    caption?: string;
  };
  columnsPerHalfPage: number;
  charsPerColumn: number;
  folios: AncientBookFolio[];
  updatedAt: string;
}

export type AncientBookSummary = Omit<AncientBookEdition, 'folios'> & {
  folioCount: number;
  columnCount: number;
  entryCount: number;
};

export interface ManuscriptPlateEntry {
  filename: string;
  plateCode?: string;
  label?: string;
  width?: number;
  height?: number;
  url: string;
}

export interface ManuscriptPlateManifest {
  version: 1;
  bookId: string;
  manuscriptTitle?: string;
  sourcePdfName?: string;
  totalPlates: number;
  folios: Record<string, ManuscriptPlateEntry[]>;
  updatedAt: string;
}

export interface CollationManuscriptSummary extends AncientBookSummary {
  hasPlates: boolean;
  plateCount: number;
  boundFolioCount: number;
  sourcePdfName?: string;
  coverPlateUrl?: string;
}

// =============================================================================
// Study & Reading Time Statistics (Bencho Stacked Bars)
// =============================================================================
