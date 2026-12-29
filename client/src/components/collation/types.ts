import type { CollationTexExportStats } from '../../api';
import type { AncientBookColumn, AncientBookFolio } from '../../types';

export type VerticalPaperTheme = 'paper' | 'dark' | 'red' | 'bamboo';

export const PAPER_THEMES: Array<{ id: VerticalPaperTheme; labelZh: string; labelEn: string; cls: string }> = [
  { id: 'paper', labelZh: '宣紙古刻', labelEn: 'Xuan Paper', cls: 'ancient-folio-paper' },
  { id: 'dark', labelZh: '墨箋暗色', labelEn: 'Dark Ink', cls: 'ancient-folio-dark' },
  { id: 'red', labelZh: '硃絲欄', labelEn: 'Vermilion', cls: 'ancient-folio-red' },
  { id: 'bamboo', labelZh: '仿古竹紙', labelEn: 'Bamboo', cls: 'ancient-folio-bamboo' },
];

export interface TexPreviewConfig {
  scope: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute';
  layoutStyle: 'woodblock' | 'table' | 'horizontal' | 'leipzig';
  borderTheme: 'black' | 'red' | 'bamboo';
  fontPreset: 'auto' | 'macos' | 'overleaf' | 'babelstone';
  glossPkg: 'expex' | 'gb4e';
  includeGlosses: boolean;
  includeSubText: boolean;
  showExampleHeader: boolean;
  pageBreakPerFolio: boolean;
  standalone: boolean;
  includeTranslation: boolean;
  includeFolioHeaders: boolean;
  columnGap: number;
  customLines?: Array<{
    page?: number;
    vertical: boolean;
    bbox: [number, number, number, number];
    pageWidth?: number;
    pageHeight?: number;
    text: string;
  }>;
}

export interface TexPreviewState {
  format: 'tex' | 'txt';
  filename: string;
  tex: string;
  label: string;
  stats?: CollationTexExportStats;
  xelatexAvailable?: boolean;
  config: TexPreviewConfig;
}

export interface CollationEntryMeta {
  folioIdx: number;
  folio: AncientBookFolio;
  col: AncientBookColumn;
}
