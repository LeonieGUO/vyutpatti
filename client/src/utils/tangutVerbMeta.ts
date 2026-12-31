import type {
  VerbFreqBreakdown,
  VerbPrivateExample,
  VerbPrivateOverlayEntry,
  VerbPrivateOverlayFile,
  VerbProvenanceItem,
  VerbVerificationStatus,
} from '../../../shared/contracts/tangutLexiconContracts';

export type {
  VerbFreqBreakdown,
  VerbPrivateExample,
  VerbPrivateOverlayEntry,
  VerbPrivateOverlayFile,
  VerbProvenanceItem,
  VerbVerificationStatus,
};

export type VerbVolitionality = 'autonomous' | 'heteronomous' | 'both';
export type VerbTransitivity = 'vt' | 'vdt' | 'vi' | 'vi/vt' | 'aux';
export type VerbQuadrant = 'tr_auto' | 'tr_het' | 'tr_both' | 'intr_auto' | 'intr_het' | 'intr_both' | 'aux';
export type VerbMorphClass =
  | 'class1'
  | 'class2'
  | 'class3'
  | 'class4'
  | 'class5'
  | 'voicing'
  | 'tense_vowel'
  | 'invariant';
export type VerbCaseFrame =
  | 'ERG-ABS/AntiERG'
  | 'ERG/ABS-DAT-ABS'
  | 'EXP-ABS/AntiERG'
  | 'ABS-LOC/ALL'
  | 'ABS-COM'
  | 'ABS'
  | 'CAUS/APPL'
  | 'COP/EQU';

export type VerbDirFlex =
  | 'orientable_motion'
  | 'coexpression'
  | 'aspectual_dja2'
  | 'non_strict'
  | 'lexical_virtual'
  | 'lexical_opaque';

export type VerbTemplateSlot =
  | 'deriv_1'
  | 'deriv_2'
  | 'deriv_3'
  | 'deriv_4'
  | 'infl_6'
  | 'infl_7'
  | 'aux_true'
  | 'clause_matrix'
  | 'tame_prefix';

export interface TangutVerbDerivPair {
  ch: string;
  rel: string;
}

export interface TangutVerbExample {
  tangut: string;
  chinese: string;
  source?: string;
}

export interface TangutVerbEntry {
  a: string;
  b?: string;
  gxA: string;
  ghcA: string;
  rhymeA?: string;
  gxB?: string;
  ghcB?: string;
  rhymeB?: string;
  zh: string;
  en: string;
  vol: VerbVolitionality;
  tr: VerbTransitivity;
  quad: VerbQuadrant;
  cls: VerbMorphClass;
  trigger?: string;
  frame: VerbCaseFrame;
  frameDetail: string;
  agr?: string;
  tib?: string;
  deriv?: TangutVerbDerivPair;
  note?: string;
  dirs?: string[];
  dirFlex?: VerbDirFlex;
  dirNote?: string;
  tplSlot?: VerbTemplateSlot;
  negs?: string[];
  agrAtt?: string[];
  caseStats?: Record<string, number>;
  causAtt?: number;
  src?: string[];
  ex?: TangutVerbExample;
  curated: boolean;
  status?: VerbVerificationStatus;
  freq: number;
}

export interface TangutVerbDictPayload {
  version: string;
  title: string;
  titleEn: string;
  totalEntries: number;
  curatedCount: number;
  alternatingCount: number;
  withDirPrefix: number;
  withTibetan: number;
  withDirFlex?: number;
  withExample?: number;
  withPublicWitness?: number;
  statusCounts?: { verified: number; scholarly: number; draft: number };
  freqBasis?: { zh: string; en: string };
  auditMethodology?: { zh: string; en: string };
  volitionality: Record<string, number>;
  transitivity: Record<string, number>;
  quadrants: Record<string, number>;
  classes: Record<string, number>;
  frames: Record<string, number>;
  dirFlexCounts?: Record<string, number>;
  tplSlotCounts?: Record<string, number>;
  entries: TangutVerbEntry[];
}

export interface TangutVerbStore {
  meta: Omit<TangutVerbDictPayload, 'entries'>;
  entries: TangutVerbEntry[];
  byStem: Map<string, TangutVerbEntry>;
  searchIndex: Array<{ entry: TangutVerbEntry; zhNorm: string; phonNorm: string }>;
  privateOverlay?: VerbPrivateOverlayFile | null;
  privateOverlayReason?: string;
}

export const VERB_VOL_META: Record<
  VerbVolitionality,
  { zh: string; en: string; short: string; color: string; bg: string }
> = {
  autonomous: {
    zh: '自主／可控 (Autonomous)',
    en: 'Autonomous',
    short: '自主 Autonomous',
    color: '#34d399',
    bg: 'rgba(52, 211, 153, 0.14)',
  },
  heteronomous: {
    zh: '非自主／不可控 (Heteronomous)',
    en: 'Heteronomous',
    short: '非自主 Heteronomous',
    color: '#f472b6',
    bg: 'rgba(244, 114, 182, 0.14)',
  },
  both: {
    zh: '雙向／語境依存 (Both)',
    en: 'Context-dependent',
    short: '雙向 Both',
    color: '#fbbf24',
    bg: 'rgba(251, 191, 36, 0.13)',
  },
};

export const VERB_TR_META: Record<
  VerbTransitivity,
  { zh: string; en: string; short: string; color: string; bg: string }
> = {
  vt: { zh: '及物二價 (vt)', en: 'Transitive', short: '及物 vt', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.14)' },
  vdt: { zh: '雙及物三價 (vdt)', en: 'Ditransitive', short: '雙及物 vdt', color: '#a78bfa', bg: 'rgba(167, 139, 250, 0.15)' },
  vi: { zh: '不及物一價 (vi)', en: 'Intransitive', short: '不及物 vi', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.13)' },
  'vi/vt': { zh: '不及物／及物雙用', en: 'Ambitransitive', short: '雙用 vi/vt', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.13)' },
  aux: { zh: '助動詞／輕動詞／繫詞', en: 'Auxiliary / Copula', short: '助動/繫詞', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.15)' },
};

export const VERB_CLASS_META: Record<
  VerbMorphClass,
  { zh: string; en: string; color: string; bg: string }
> = {
  class1: { zh: 'Class I (i/e→o 人稱)', en: 'Class I (i/e→o)', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.15)' },
  class2: { zh: 'Class II (u→o 人稱)', en: 'Class II (u→o)', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.15)' },
  class3: { zh: 'Class III (ji→jɨ 時制 Σ₂/Σ₁)', en: 'Class III (TAM Σ₂/Σ₁)', color: '#f472b6', bg: 'rgba(244, 114, 182, 0.15)' },
  class4: { zh: 'Class IV (jij→ji 人稱)', en: 'Class IV (jij→ji)', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.15)' },
  class5: { zh: 'Class V / 不規則交替', en: 'Class V / Irregular', color: '#f87171', bg: 'rgba(248, 113, 113, 0.15)' },
  voicing: { zh: '清濁聲母交替 (§41)', en: 'Voicing Pair (§41)', color: '#34d399', bg: 'rgba(52, 211, 153, 0.15)' },
  tense_vowel: { zh: '緊元音增價 (§45)', en: 'Tense-Vowel Caus. (§45)', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.15)' },
  invariant: { zh: '弱動詞／無詞幹交替', en: 'Invariant', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)' },
};

export const VERB_FRAME_META: Record<
  VerbCaseFrame,
  { zh: string; en: string; color: string; bg: string }
> = {
  'ERG-ABS/AntiERG': { zh: 'ERG-ABS / ABS-AntiERG(𗗙)', en: 'ERG-ABS / DOM', color: '#93c5fd', bg: 'rgba(59, 130, 246, 0.14)' },
  'ERG/ABS-DAT-ABS': { zh: 'ERG/ABS-DAT(𗗙)-ABS 次位格', en: 'Secondative Ditrans.', color: '#c4b5fd', bg: 'rgba(139, 92, 246, 0.15)' },
  'EXP-ABS/AntiERG': { zh: 'EXP(ABS)-ABS/AntiERG 經歷者', en: 'Experiencer Frame', color: '#f9a8d4', bg: 'rgba(236, 72, 153, 0.14)' },
  'ABS-LOC/ALL': { zh: 'ABS-LOC/ALL 位移處所', en: 'ABS-LOC/ALL', color: '#67e8f9', bg: 'rgba(6, 182, 212, 0.14)' },
  'ABS-COM': { zh: 'ABS-COM(𗑠) 伴隨格', en: 'ABS-COM (𗑠)', color: '#5eead4', bg: 'rgba(20, 184, 166, 0.14)' },
  ABS: { zh: 'ABS 純通格一價', en: 'ABS Intrans.', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.13)' },
  'CAUS/APPL': { zh: '派生增價／助動詞', en: 'Deriv. / Aux', color: '#fdba74', bg: 'rgba(249, 115, 22, 0.15)' },
  'COP/EQU': { zh: 'ABS-ABS 判斷繫詞', en: 'Equative Copula', color: '#fde68a', bg: 'rgba(245, 158, 11, 0.14)' },
};

export const VERB_DIR_FLEX_META: Record<
  VerbDirFlex,
  { zh: string; en: string; color: string; bg: string }
> = {
  orientable_motion: { zh: '空間位移趨向可易', en: 'Orientable Motion', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)' },
  coexpression: { zh: '協同表意（前綴換義）', en: 'Co-expression', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' },
  aspectual_dja2: { zh: 'PFV / IPFV 𗞞 交替', en: 'PFV/IPFV dja²-', color: '#f472b6', bg: 'rgba(244, 114, 182, 0.15)' },
  non_strict: { zh: '非嚴格詞彙化', en: 'Non-strict Lex.', color: '#a78bfa', bg: 'rgba(167, 139, 250, 0.14)' },
  lexical_virtual: { zh: '虛擬位移詞彙化', en: 'Fictive Motion Lex.', color: '#34d399', bg: 'rgba(52, 211, 153, 0.13)' },
  lexical_opaque: { zh: '不透明特質詞彙化', en: 'Opaque Lex.', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.14)' },
};

export const VERB_TPL_SLOT_META: Record<
  VerbTemplateSlot,
  { zh: string; en: string; color: string; bg: string }
> = {
  deriv_1: { zh: '槽位 +1 派生施用 APPL', en: 'Slot +1 APPL', color: '#34d399', bg: 'rgba(52, 211, 153, 0.16)' },
  deriv_2: { zh: '槽位 +2 伴隨運動 AM', en: 'Slot +2 AM', color: '#2dd4bf', bg: 'rgba(45, 212, 191, 0.15)' },
  deriv_3: { zh: '槽位 +3 派生使役 CAUS', en: 'Slot +3 CAUS', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.16)' },
  deriv_4: { zh: '槽位 +4 派生應然 DEON', en: 'Slot +4 DEON', color: '#fbbf24', bg: 'rgba(251, 191, 36, 0.16)' },
  infl_6: { zh: '槽位 +6 屈折將來 FUT', en: 'Slot +6 FUT', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.16)' },
  infl_7: { zh: '槽位 +7 屈折 TAME', en: 'Slot +7 TAME', color: '#a78bfa', bg: 'rgba(167, 139, 250, 0.16)' },
  aux_true: { zh: '模板外助動詞（屈折後移）', en: 'Migrating Aux', color: '#f472b6', bg: 'rgba(244, 114, 182, 0.16)' },
  clause_matrix: { zh: '子句論元動詞', en: 'Clause-taking V', color: '#60a5fa', bg: 'rgba(96, 165, 250, 0.15)' },
  tame_prefix: { zh: '槽位 -3/-2 TAME 前綴', en: 'Slot -3/-2 TAME', color: '#f87171', bg: 'rgba(248, 113, 113, 0.15)' },
};
