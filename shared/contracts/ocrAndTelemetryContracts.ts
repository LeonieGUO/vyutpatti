export type TangutOcrEngineMode = 'dual' | 'vyutpatti' | 'mixocr';

export interface DualCollateBilmCandidate {
  char: string;
  prob: number;
}

export interface DualCollateToken {
  index: number;
  charA: string;
  charB: string;
  status: 'agree' | 'diff' | 'only_a' | 'only_b';
  selected: string;
  bilmCandidates: DualCollateBilmCandidate[];
  glyphCropDataUrl?: string;
}

export interface DualCollateLine {
  page: number;
  lineIndex: number;
  vertical: boolean;
  bbox: [number, number, number, number];
  pageWidth?: number;
  pageHeight?: number;
  textA: string;
  textB: string;
  cropDataUrl: string;
  tokens: DualCollateToken[];
}

export interface DualCollateSummary {
  lineCount: number;
  totalChars: number;
  agreeChars: number;
  diffChars: number;
  agreementRate: number;
  seconds: number;
}

export interface DualCollateResult {
  mode: TangutOcrEngineMode;
  dualActive: boolean;
  engine: string;
  engineAName: string;
  engineBName: string;
  mixocrAvailable: boolean;
  text: string;
  textA: string;
  textB: string;
  summary: DualCollateSummary;
  lines: DualCollateLine[];
}

export type StudyBucketKey =
  | 'reader'
  | 'lexicon'
  | 'corpus'
  | 'gloss_syntax'
  | 'kb_notes'
  | 'tools';

export interface StackedSeriesBar {
  id: string;
  label: string;
  shortLabel: string;
  totalSeconds: number;
  segments: Record<string, number>;
  belowSeconds: number;
  belowLabel?: string;
}

export interface StudyModuleSummaryRow {
  key: StudyBucketKey;
  totalSeconds: number;
  periodDaySeconds: number;
  periodWeekSeconds: number;
  sharePct: number;
  belowBaseline?: boolean;
}

export interface StudyDocSummaryRow {
  docId: string;
  title: string;
  author?: string;
  totalSeconds: number;
  periodDaySeconds: number;
  periodWeekSeconds: number;
  lastReadAt: string;
  sharePct: number;
}

export interface StudyTimeSummary {
  updatedAt: string;
  todayDate: string;
  todaySeconds: number;
  thisWeekSeconds: number;
  allTimeSeconds: number;
  streakDays: number;
  activeDaysTotal: number;
  moduleSeries: {
    day: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
    week: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
  };
  docSeries: {
    topDocIds: string[];
    topDocLabels: Record<string, string>;
    day: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
    week: {
      totalSeconds: number;
      startLabel: string;
      endLabel: string;
      bars: StackedSeriesBar[];
    };
  };
  modules: StudyModuleSummaryRow[];
  documents: StudyDocSummaryRow[];
}

export interface AppUpdateCommit {
  sha: string;
  message: string;
  date?: string;
}

export type AppUpdateStage =
  | 'idle'
  | 'pulling'
  | 'installing'
  | 'building'
  | 'restarting'
  | 'done'
  | 'error';

export interface AppUpdateStatus {
  supported: boolean;
  isGitRepo: boolean;
  canOneClickUpdate: boolean;
  currentVersion: string;
  localSha: string;
  remoteSha: string;
  branch: string;
  behindCount: number;
  hasUpdate: boolean;
  dirtyTrackedFiles: number;
  commits: AppUpdateCommit[];
  repoUrl: string;
  checkedAt: string;
  error?: string;
  updating: boolean;
  updateState: AppUpdateStage;
  updateMessage?: string;
}

export interface ApplyAppUpdateResult {
  ok: boolean;
  status: AppUpdateStatus;
  log: string;
  willRestart: boolean;
  error?: string;
}
