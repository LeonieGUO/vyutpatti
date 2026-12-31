export type {
  ApplyAppUpdateResult,
  AppUpdateCommit,
  AppUpdateStage,
  AppUpdateStatus,
  StackedSeriesBar,
  StudyBucketKey,
  StudyDocSummaryRow,
  StudyModuleSummaryRow,
  StudyTimeSummary,
} from '../../../shared/contracts/ocrAndTelemetryContracts';

// =============================================================================
// Library Data Composition Meter (Bencho Context Meter)
// =============================================================================

export interface LibraryMeterSegment {
  id: string;
  labelZh: string;
  labelEn: string;
  value: number;
  sharePct: number;
  detailZh: string;
  detailEn: string;
  navTarget?: 'reader' | 'lexicon' | 'corpus' | 'catalog' | 'gloss' | 'ime';
}

export interface LibraryCompositionSummary {
  updatedAt: string;
  dataDir: string;
  records: {
    total: number;
    segments: LibraryMeterSegment[];
  };
  storage: {
    totalBytes: number;
    segments: LibraryMeterSegment[];
  };
}
