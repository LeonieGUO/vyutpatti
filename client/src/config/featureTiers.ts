/**
 * Canonical product-scope taxonomy distinguishing Vyutpatti's core scholarly
 * Tangut philology modules from optional / experimental research workspaces.
 */

export type MainViewId =
  | 'home'
  | 'reader'
  | 'corpus'
  | 'collation'
  | 'syntax'
  | 'lexicon'
  | 'catalog'
  | 'converter'
  | 'ime'
  | 'dw-blogs'
  | 'kb'
  | 'notes'
  | 'gloss'
  | 'review';

export type ModuleTier = 'core' | 'experimental';

export interface ModuleTierSpec {
  id: MainViewId;
  tier: ModuleTier;
  labelZh: string;
  labelEn: string;
}

export const MODULE_TIERS: Record<MainViewId, ModuleTierSpec> = {
  home: { id: 'home', tier: 'core', labelZh: '主頁入口', labelEn: 'Home Portal' },
  lexicon: { id: 'lexicon', tier: 'core', labelZh: '西夏語字詞檢索', labelEn: 'Tangut Lexicon & Verbinator' },
  corpus: { id: 'corpus', tier: 'core', labelZh: '西夏語語料庫', labelEn: 'Tangut Corpus & Classics' },
  catalog: { id: 'catalog', tier: 'core', labelZh: '存世西夏文獻檢索', labelEn: 'Extant Manuscript Catalogs' },
  collation: { id: 'collation', tier: 'core', labelZh: '圖版對校', labelEn: 'Plate Collation' },
  reader: { id: 'reader', tier: 'core', labelZh: '雙語文本閱讀器', labelEn: 'Bilingual Reader' },
  ime: { id: 'ime', tier: 'core', labelZh: '西夏文輸入法', labelEn: 'Tangut IME' },
  converter: { id: 'converter', tier: 'core', labelZh: '西夏字體轉換器', labelEn: 'Font Converter' },
  gloss: { id: 'gloss', tier: 'experimental', labelZh: '萊比錫標註工坊', labelEn: 'Leipzig Gloss Studio' },
  syntax: { id: 'syntax', tier: 'experimental', labelZh: 'UD 句法與依存樹', labelEn: 'UD Syntax Workbench' },
  kb: { id: 'kb', tier: 'experimental', labelZh: '研究知識庫', labelEn: 'Research Knowledge Base' },
  notes: { id: 'notes', tier: 'experimental', labelZh: '筆記中心', labelEn: 'Notes Hub' },
  review: { id: 'review', tier: 'experimental', labelZh: '文獻綜述', labelEn: 'Literature Review' },
  'dw-blogs': { id: 'dw-blogs', tier: 'experimental', labelZh: '學術部落格同步', labelEn: 'Academic Blogs Feed' },
};

export function isExperimentalModule(viewId: MainViewId): boolean {
  return MODULE_TIERS[viewId]?.tier === 'experimental';
}

export function listModulesByTier(tier: ModuleTier): ModuleTierSpec[] {
  return Object.values(MODULE_TIERS).filter((m) => m.tier === tier);
}
