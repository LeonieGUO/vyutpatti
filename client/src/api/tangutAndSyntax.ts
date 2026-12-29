import type {
  TangutCatalogEntry,
  TangutCatalogMeta,
  TangutDictEntry,
  TangutDictExample,
  TangutDictMeta,
  TangutLexiconLookupResult,
  TreebankStats,
  UdCompareResponse,
  UdCrossLinguisticResponse,
  UdTreebankMeta,
  ConlluSentence,
  GrewSearchResponse,
} from '../types';
import { handleJson } from './http';

// --- Local Private Tangut Dictionaries (Han Xiaomang & Li Fanwen) ---
export async function fetchTangutDictMetaApi(): Promise<TangutDictMeta> {
  const res = await fetch('/api/tangut-dict/meta');
  return handleJson<TangutDictMeta>(res);
}

export async function searchTangutDictExamplesApi(params?: {
  q?: string;
  book?: string;
  dictSource?: 'all' | 'han' | 'li';
  limit?: number;
  offset?: number;
}): Promise<{
  available: boolean;
  totalExamples: number;
  filteredExamples: number;
  examples: TangutDictExample[];
}> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.book) sp.set('book', params.book);
  if (params?.dictSource && params.dictSource !== 'all') sp.set('dictSource', params.dictSource);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/tangut-dict/examples?${sp.toString()}`);
  return handleJson(res);
}

export async function searchTangutDictEntriesApi(params?: {
  q?: string;
  type?: 'all' | 'head' | 'word';
  limit?: number;
  offset?: number;
}): Promise<{
  available: boolean;
  totalEntries: number;
  filteredEntries: number;
  liPagesAvailable: boolean;
  directLiPages: Array<{ key: string; pageId: string }>;
  entries: TangutDictEntry[];
}> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.type) sp.set('type', params.type);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/tangut-dict/entries?${sp.toString()}`);
  return handleJson(res);
}

export function getLiFanwenPageUrl(pageId: string): string {
  return `/api/tangut-dict/li-page/${encodeURIComponent(pageId)}`;
}

export function getHanXiaomangPageUrl(pageId: string): string {
  return `/api/tangut-dict/han-page/${encodeURIComponent(pageId)}`;
}

export async function stepHanXiaomangPageApi(
  pageId: string,
  delta: number,
): Promise<string | null> {
  const res = await fetch(
    `/api/tangut-dict/han-page-step/${encodeURIComponent(pageId)}?delta=${delta >= 0 ? 1 : -1}`,
  );
  const data = await handleJson<{ pageId: string | null }>(res);
  return data.pageId || null;
}

export async function batchGlossTangutDictDraftsApi(params: {
  book?: string;
  q?: string;
  limit?: number;
}): Promise<{ ok: boolean; addedCount: number; skippedCount: number; failedCount: number }> {
  const res = await fetch('/api/tangut-dict/batch-gloss-drafts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return handleJson(res);
}

// --- Unified Tangut Lexicon & Grammar Lookup ---
export async function lookupTangutLexiconApi(params: {
  q: string;
  fuzzy?: boolean;
  limit?: number;
}): Promise<TangutLexiconLookupResult> {
  const sp = new URLSearchParams();
  sp.set('q', params.q);
  if (params.fuzzy === false) sp.set('fuzzy', '0');
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/lookup?${sp.toString()}`);
  return handleJson<TangutLexiconLookupResult>(res);
}

export async function getTangutCangjieRootsApi(): Promise<import('../types').TangutCangjieRootsResponse> {
  const res = await fetch('/api/tangut-ime/cangjie-roots');
  return handleJson<import('../types').TangutCangjieRootsResponse>(res);
}

// --- Tangut Online IME, Radicals, Similar Glyphs & Chinese-Semantic Lookup ---
export async function queryTangutImeApi(params: {
  mode?: import('../types').TangutImeMode;
  q: string;
  page?: number;
  pageSize?: number;
}): Promise<import('../types').TangutImeQueryResult> {
  const sp = new URLSearchParams();
  if (params.mode) sp.set('mode', params.mode);
  sp.set('q', params.q);
  if (params.page) sp.set('page', String(params.page));
  if (params.pageSize) sp.set('pageSize', String(params.pageSize));
  const res = await fetch(`/api/tangut-ime/query?${sp.toString()}`);
  return handleJson(res);
}

export async function fetchTangutRadicalsApi(params?: {
  position?: string;
  limit?: number;
}): Promise<{ totalRadicals: number; radicals: import('../types').TangutRadicalInfo[] }> {
  const sp = new URLSearchParams();
  if (params?.position && params.position !== 'all') sp.set('position', params.position);
  if (params?.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/radicals?${sp.toString()}`);
  return handleJson(res);
}

export async function searchTangutByRadicalsApi(params: {
  components: string[];
  position?: string;
  strokes?: number;
  limit?: number;
}): Promise<{
  components: string[];
  position: string;
  total: number;
  matches: import('../types').TangutRadicalCharMatch[];
}> {
  const sp = new URLSearchParams();
  sp.set('components', params.components.join(','));
  if (params.position && params.position !== 'all') sp.set('position', params.position);
  if (params.strokes) sp.set('strokes', String(params.strokes));
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/by-radical?${sp.toString()}`);
  return handleJson(res);
}

export async function findSimilarTangutGlyphsApi(params: {
  char: string;
  limit?: number;
}): Promise<{
  target: string;
  targetInfo: import('../types').TangutRadicalCharMatch | null;
  similar: import('../types').SimilarGlyphMatch[];
}> {
  const sp = new URLSearchParams();
  sp.set('char', params.char);
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/similar?${sp.toString()}`);
  return handleJson(res);
}

export async function searchTangutByChineseApi(params: {
  q: string;
  limit?: number;
}): Promise<{
  query: string;
  normalizedQuery: string;
  total: number;
  matches: import('../types').ChineseMeaningMatch[];
}> {
  const sp = new URLSearchParams();
  sp.set('q', params.q);
  if (params.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/tangut-lexicon/by-chinese?${sp.toString()}`);
  return handleJson(res);
}

// --- Zhang Enfu (2024) Extant Tangut & Khara-Khoto Manuscript Catalog ---
export async function fetchTangutCatalogMetaApi(): Promise<TangutCatalogMeta> {
  const res = await fetch('/api/tangut-catalog/meta');
  return handleJson<TangutCatalogMeta>(res);
}

export async function searchTangutCatalogApi(params?: {
  q?: string;
  collection?: string;
  source?: string;
  limit?: number;
  offset?: number;
}): Promise<{
  available: boolean;
  totalEntries: number;
  filteredEntries: number;
  entries: TangutCatalogEntry[];
}> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.collection && params.collection !== 'all') sp.set('collection', params.collection);
  if (params?.source && params.source !== 'all') sp.set('source', params.source);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/tangut-catalog/search?${sp.toString()}`);
  return handleJson(res);
}

// --- Built-in Tangut Font Converter ---
export type TangutFontScheme = 'auto' | 'unicode' | 'jys' | 'tw_tangut' | 'tw_xmxh' | 'lid';
export type TangutFontOverrideScheme = Exclude<TangutFontScheme, 'auto'> | 'ignore';

export interface DocFontInventoryItem {
  name: string;
  runCount: number;
  charCount: number;
  convertedCount: number;
  detectedScheme: Exclude<TangutFontScheme, 'auto'> | null;
  appliedScheme: TangutFontOverrideScheme | null;
  sample: string;
  locations?: string[];
}

export interface DocxPartStats {
  body: number;
  footnotes: number;
  endnotes: number;
  headersFooters: number;
  comments: number;
}

export interface TangutConverterMeta {
  version: string;
  source: string;
  counts: Record<string, number>;
  schemes: Array<{ id: TangutFontScheme; label: string; desc: string }>;
}

export interface TangutTextConvertResult {
  output: string;
  convertedCount: number;
  unchangedCount: number;
  unmappedChars: string[];
  detectedSource: Exclude<TangutFontScheme, 'auto'>;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
}

export interface TangutFileConvertResult extends TangutTextConvertResult {
  filename: string;
  outputFilename: string;
  outputMime: string;
  outputBase64: string;
  fileType: 'docx' | 'pdf' | 'text';
  detectedFontsInDoc?: Record<string, number>;
  allFontsInDoc?: DocFontInventoryItem[];
  partStats?: DocxPartStats;
  outputWordFont?: string;
  pageCount?: number;
  previewTruncated?: boolean;
  convertedFromLegacyDoc?: boolean;
}

export async function fetchTangutConverterMeta(): Promise<TangutConverterMeta> {
  const res = await fetch('/api/tangut-converter/meta');
  return handleJson<TangutConverterMeta>(res);
}

export async function checkLocalTangutGlosserHealthApi(url?: string): Promise<{
  ok: boolean;
  url: string;
  engine?: string;
  model?: string;
  error?: string;
}> {
  const sp = new URLSearchParams();
  if (url?.trim()) sp.set('url', url.trim());
  const res = await fetch(`/api/tangut-glosser/health?${sp.toString()}`);
  return handleJson(res);
}

export async function fetchFlagrainStatusApi(): Promise<import('../types').FlagrainModelStatus> {
  const res = await fetch('/api/flagrain/status');
  return handleJson(res);
}

export async function updateFlagrainModelApi(
  force = true,
): Promise<{ updated: boolean; status: import('../types').FlagrainModelStatus }> {
  const res = await fetch('/api/flagrain/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
  });
  return handleJson(res);
}

export async function convertTangutTextApi(payload: {
  text: string;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
}): Promise<TangutTextConvertResult> {
  const res = await fetch('/api/tangut-converter/text', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<TangutTextConvertResult>(res);
}

export async function convertTangutFileApi(payload: {
  file: File;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
  fontOverrides?: Record<string, TangutFontOverrideScheme>;
  outputWordFont?: string;
}): Promise<TangutFileConvertResult> {
  const form = new FormData();
  form.append('file', payload.file);
  form.append('sourceFont', payload.sourceFont);
  form.append('targetFont', payload.targetFont);
  if (payload.fontOverrides && Object.keys(payload.fontOverrides).length > 0) {
    form.append('fontOverrides', JSON.stringify(payload.fontOverrides));
  }
  if (payload.outputWordFont) {
    form.append('outputWordFont', payload.outputWordFont);
  }
  const res = await fetch('/api/tangut-converter/file', {
    method: 'POST',
    body: form,
  });
  return handleJson<TangutFileConvertResult>(res);
}

// =============================================================================
// Universal Dependencies Syntax Workbench API
// =============================================================================
export async function fetchUdTreebanksApi(): Promise<{ treebanks: UdTreebankMeta[] }> {
  const res = await fetch('/api/ud/treebanks');
  return handleJson(res);
}

export async function searchUdTreebankApi(payload: {
  treebankId: string;
  grewQuery?: string;
  headUpos?: string;
  depUpos?: string;
  deprel?: string;
  order?: 'any' | 'dep_before_head' | 'head_before_dep';
  keyword?: string;
  limit?: number;
}): Promise<GrewSearchResponse> {
  const res = await fetch('/api/ud/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<GrewSearchResponse>(res);
}

export async function fetchUdTreebankStatsApi(
  treebankId: string,
): Promise<{ stats: TreebankStats }> {
  const res = await fetch(`/api/ud/stats/${encodeURIComponent(treebankId)}`);
  return handleJson(res);
}

export async function compareUdTreebanksApi(
  idA: string,
  idB: string,
): Promise<UdCompareResponse> {
  const sp = new URLSearchParams({ a: idA, b: idB });
  const res = await fetch(`/api/ud/compare?${sp.toString()}`);
  return handleJson<UdCompareResponse>(res);
}

export async function fetchUdCrossLinguisticApi(): Promise<UdCrossLinguisticResponse> {
  const res = await fetch('/api/ud/cross-linguistic');
  return handleJson<UdCrossLinguisticResponse>(res);
}

export async function fetchUdSentenceApi(
  treebankId: string,
  sentId: string,
): Promise<{ sentence: ConlluSentence }> {
  const res = await fetch(
    `/api/ud/sentence/${encodeURIComponent(treebankId)}/${encodeURIComponent(sentId)}`,
  );
  return handleJson(res);
}

export async function uploadCustomUdTreebankApi(payload: {
  name: string;
  shortName?: string;
  language: string;
  languageCode?: string;
  family?: string;
  description?: string;
  file?: File;
  conlluContent?: string;
}): Promise<{ treebank: UdTreebankMeta; treebanks: UdTreebankMeta[] }> {
  if (payload.file) {
    const form = new FormData();
    form.append('file', payload.file);
    form.append('name', payload.name);
    if (payload.shortName) form.append('shortName', payload.shortName);
    form.append('language', payload.language);
    if (payload.languageCode) form.append('languageCode', payload.languageCode);
    if (payload.family) form.append('family', payload.family);
    if (payload.description) form.append('description', payload.description);
    const res = await fetch('/api/ud/treebanks/upload', { method: 'POST', body: form });
    return handleJson(res);
  }
  const res = await fetch('/api/ud/treebanks/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteCustomUdTreebankApi(
  id: string,
): Promise<{ ok: boolean; treebanks: UdTreebankMeta[] }> {
  const res = await fetch(`/api/ud/treebanks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export interface TangutDictBootstrapStatus {
  phase: 'idle' | 'downloading' | 'ready' | 'partial' | 'error';
  textDbReady: boolean;
  liPagesReady: boolean;
  hanPagesReady: boolean;
  scanPolicy?: 'user-supplied-local-only';
  currentAsset?: string;
  currentLabel?: string;
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  completedAssets: string[];
  releaseUrl: string;
  targetDir: string;
  error?: string;
  updatedAt: string;
}

export async function fetchTangutDictBootstrapStatusApi(): Promise<TangutDictBootstrapStatus> {
  const res = await fetch('/api/tangut-lexicon/bootstrap-status');
  return handleJson<TangutDictBootstrapStatus>(res);
}

export async function triggerTangutDictBootstrapApi(options?: {
  textOnly?: boolean;
}): Promise<TangutDictBootstrapStatus> {
  const res = await fetch('/api/tangut-lexicon/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options || {}),
  });
  return handleJson<TangutDictBootstrapStatus>(res);
}

export async function importTangutScanDbApi(
  dict: 'han' | 'li',
  fileOrPath: File | string,
): Promise<{
  ok: boolean;
  dict: 'han' | 'li';
  targetFile: string;
  pageCount: number;
  sizeBytes: number;
  status: TangutDictBootstrapStatus;
}> {
  if (typeof fileOrPath === 'string') {
    const res = await fetch('/api/tangut-lexicon/import-scan-db', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dict, sourcePath: fileOrPath }),
    });
    return handleJson(res);
  }
  const form = new FormData();
  form.append('dict', dict);
  form.append('file', fileOrPath);
  const res = await fetch('/api/tangut-lexicon/import-scan-db', {
    method: 'POST',
    body: form,
  });
  return handleJson(res);
}

