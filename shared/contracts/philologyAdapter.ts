/**
 * Unified data-access contract ("One Core, Three Targets") decoupling Vyutpatti UI
 * from transport specifics (Desktop Express API vs. GitHub Pages static webdata shards).
 */
export type RuntimeMode = 'desktop' | 'static';

export interface AdapterCapabilities {
  readonly canWriteLibrary: boolean;
  readonly canRunAiModels: boolean;
  readonly canExportTex: boolean;
}

/** Compact tuple from `webdata/han_index.json` */
export type HanIndexRow = [
  headword: string,
  kind: number,
  reading: string,
  gx: string,
  kls: string,
  fourCorner: string,
  strokes: string,
  chineseTrans: string,
  gloss: string,
  radical: string,
  shardId: string,
];

export interface DictExampleRecord {
  et?: string;
  tangut?: string;
  ez?: string;
  citation?: string;
  book?: string;
}

export interface HanDictShardRecord {
  t?: string;
  rd?: string;
  gx?: string;
  rh?: string;
  kls?: string;
  fc?: string;
  st?: string;
  ct?: string;
  gs?: string;
  sh?: string;
  ph?: string;
  sp?: string;
  ls?: string;
  d?: {
    vb?: string[];
    ic?: string;
    rad?: string;
    sn?: Array<{ num?: string; text?: string; examples?: DictExampleRecord[] }>;
    cp?: Array<{
      head?: string;
      text?: string;
      senses?: Array<{ text?: string; examples?: DictExampleRecord[] }>;
      examples?: DictExampleRecord[];
    }>;
  };
}

export interface LiDictShardRecord {
  ln?: string;
  fc?: string;
  pg?: string;
  ph?: string;
  en?: string;
  cn?: string;
  ex?: DictExampleRecord[];
}

export interface DictShardPayload {
  h: Record<string, HanDictShardRecord[]>;
  l: Record<string, LiDictShardRecord[]>;
}

/** Compact pregloss tuple: [tokens[gla, glb, glc][], freeTranslation] */
export type PreglossTuple = [Array<[string, string, string]>, string];

export interface PhilologyDataAdapter {
  readonly mode: RuntimeMode;
  readonly capabilities: AdapterCapabilities;
  loadHanIndex(): Promise<HanIndexRow[]>;
  loadDictShard(shardId: string): Promise<DictShardPayload>;
  loadPregloss(tangutText: string): Promise<PreglossTuple | null>;
}
