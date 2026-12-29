import type {
  ActiveReviewQueueResponse,
  AncientBookColumn,
  AncientBookEdition,
  AncientBookSummary,
  CollationManuscriptSummary,
  ManuscriptPlateManifest,
  DualCollateResult,
  GlossCapabilities,
  GlossCorpusResponse,
  GlossLang,
  TangutOcrEngineMode,
  GrammarKbRecord,
  InterpretationStance,
  LeipzigGlossResult,
  MorphemeConcordanceResponse,
  ParagraphItem,
  ParallelEditionDetailResponse,
  ParallelEditionSummary,
} from '../types';
import { handleJson, streamSsePost } from './http';

export async function fetchGlossCapabilities(): Promise<GlossCapabilities> {
  const res = await fetch('/api/gloss/capabilities');
  return handleJson<GlossCapabilities>(res);
}

export async function runVakbodOcrApi(
  file: File,
  lang: GlossLang = 'auto',
  tangutEngine: TangutOcrEngineMode = 'vyutpatti',
): Promise<{ text: string; engine: string; lang: GlossLang; uncertainCount?: number }> {
  const form = new FormData();
  form.append('file', file);
  form.append('lang', lang);
  if (lang === 'tangut') {
    form.append('tangutEngine', tangutEngine);
  }
  const res = await fetch('/api/gloss/ocr', {
    method: 'POST',
    body: form,
  });
  return handleJson(res);
}

export async function runTangutDualCollateApi(
  file: File,
  options?: {
    mode?: TangutOcrEngineMode;
    direction?: 'auto' | 'h' | 'v';
    script?: 'tangut' | 'auto';
  },
): Promise<DualCollateResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('mode', options?.mode || 'dual');
  form.append('direction', options?.direction || 'auto');
  form.append('script', options?.script || 'tangut');
  const res = await fetch('/api/gloss/ocr-collate', {
    method: 'POST',
    body: form,
  });
  return handleJson<DualCollateResult>(res);
}

export async function saveTangutCollateFeedbackApi(payload: {
  sourceName: string;
  lines: Array<{
    goldText: string;
    textA: string;
    textB: string;
    vertical: boolean;
    cropDataUrl?: string;
  }>;
}): Promise<{ ok: boolean; savedLines: number; feedbackDir: string }> {
  const res = await fetch('/api/gloss/ocr-collate/save-feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function translitWithVakbodApi(
  text: string,
  lang: GlossLang = 'auto',
): Promise<{
  script: string;
  normalized: string;
  transliteration: string;
  tangutHints?: string;
  usedVakbod: boolean;
}> {
  const res = await fetch('/api/gloss/translit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, lang }),
  });
  return handleJson(res);
}

export async function generateLeipzigGlossApi(payload: {
  text: string;
  lang?: GlossLang;
  model?: string;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
}): Promise<LeipzigGlossResult> {
  const res = await fetch('/api/gloss/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<LeipzigGlossResult>(res);
}

export async function streamLeipzigGlossApi(
  payload: {
    text: string;
    lang?: GlossLang;
    model?: string;
    includeSyntaxNote?: boolean;
    exampleStartNum?: number;
    forceRefresh?: boolean;
  },
  onEvent: (eventName: string, data: unknown) => void,
  signal?: AbortSignal,
): Promise<void> {
  return streamSsePost('/api/gloss/generate-stream', payload, { onEvent, signal });
}

export async function generateParagraphLeipzigGlossApi(
  docId: string,
  paragraphId: string,
  payload?: {
    selectedText?: string;
    lang?: GlossLang;
    model?: string;
    includeSyntaxNote?: boolean;
    replace?: boolean;
  },
): Promise<{ paragraph: ParagraphItem } & LeipzigGlossResult> {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(docId)}/paragraphs/${encodeURIComponent(paragraphId)}/leipzig-gloss`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    },
  );
  return handleJson(res);
}


// --- Built-in Philological Gloss Corpus & Grammar Knowledge Base ---
export async function fetchGlossCorpus(params?: {
  lang?: string;
  q?: string;
  source?: string;
  status?: 'all' | 'verified' | 'imported' | 'draft';
  hasApparatus?: boolean;
  hasParallels?: boolean;
  limit?: number;
  offset?: number;
}): Promise<GlossCorpusResponse> {
  const sp = new URLSearchParams();
  if (params?.lang) sp.set('lang', params.lang);
  if (params?.q) sp.set('q', params.q);
  if (params?.source) sp.set('source', params.source);
  if (params?.status) sp.set('status', params.status);
  if (params?.hasApparatus) sp.set('hasApparatus', '1');
  if (params?.hasParallels) sp.set('hasParallels', '1');
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/corpus?${sp.toString()}`);
  return handleJson<GlossCorpusResponse>(res);
}

export async function fetchParallelEditionsApi(): Promise<{
  editions: ParallelEditionSummary[];
}> {
  const res = await fetch('/api/parallel-editions');
  return handleJson(res);
}

export async function fetchParallelEditionDetailApi(
  id: string,
  params?: {
    q?: string;
    filter?: 'all' | 'collated' | 'trilingual' | 'notes';
    section?: string;
    limit?: number;
    offset?: number;
  },
): Promise<ParallelEditionDetailResponse> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set('q', params.q);
  if (params?.filter) sp.set('filter', params.filter);
  if (params?.section && params.section !== 'all') sp.set('section', params.section);
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/parallel-editions/${encodeURIComponent(id)}?${sp.toString()}`);
  return handleJson<ParallelEditionDetailResponse>(res);
}

export async function fetchAncientBooksApi(): Promise<{
  books: AncientBookSummary[];
}> {
  const res = await fetch('/api/ancient-books');
  return handleJson(res);
}

export async function fetchAncientBookDetailApi(id: string): Promise<{
  book: AncientBookEdition;
}> {
  const res = await fetch(`/api/ancient-books/${encodeURIComponent(id)}`);
  return handleJson(res);
}

export async function extractAncientBookTextApi(file: File): Promise<{
  text: string;
  filename: string;
  ext: string;
  suggestedTitle: string;
  charCount: number;
  tangutCharCount: number;
  lineCount: number;
}> {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch('/api/ancient-books/extract-text', {
    method: 'POST',
    body: fd,
  });
  return handleJson(res);
}

export async function saveAncientBookApi(book: AncientBookEdition): Promise<{
  book: AncientBookEdition;
  books: AncientBookSummary[];
}> {
  const res = await fetch('/api/ancient-books', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ book }),
  });
  return handleJson(res);
}

export async function deleteAncientBookApi(id: string): Promise<{
  ok: boolean;
  books: AncientBookSummary[];
}> {
  const res = await fetch(`/api/ancient-books/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export async function fetchCollationManuscriptsApi(): Promise<{
  manuscripts: CollationManuscriptSummary[];
}> {
  const res = await fetch('/api/collation/manuscripts');
  return handleJson(res);
}

export async function fetchCollationManuscriptDetailApi(bookId: string): Promise<{
  book: AncientBookEdition;
  manifest: ManuscriptPlateManifest | null;
}> {
  const res = await fetch(`/api/collation/manuscripts/${encodeURIComponent(bookId)}`);
  return handleJson(res);
}

export async function updateCollationColumnApi(
  bookId: string,
  colId: string,
  patch: {
    text?: string;
    subText?: string;
    label?: string;
    folioRef?: string;
  },
): Promise<{
  ok: boolean;
  book: AncientBookEdition;
  column: AncientBookColumn;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/columns/${encodeURIComponent(colId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  );
  return handleJson(res);
}

export async function uploadCollationPlatesApi(
  bookId: string,
  files: File[],
  options?: { startFolio?: number; replaceExisting?: boolean },
): Promise<{
  ok: boolean;
  manifest: ManuscriptPlateManifest;
  manuscripts: CollationManuscriptSummary[];
}> {
  const fd = new FormData();
  for (const f of files) fd.append('files', f);
  if (options?.startFolio) fd.append('startFolio', String(options.startFolio));
  if (options?.replaceExisting !== undefined) {
    fd.append('replaceExisting', options.replaceExisting ? 'true' : 'false');
  }
  const res = await fetch(`/api/collation/manuscripts/${encodeURIComponent(bookId)}/plates`, {
    method: 'POST',
    body: fd,
  });
  return handleJson(res);
}

export async function runPlateDualCollateOcrApi(
  bookId: string,
  filename: string,
  options?: {
    mode?: TangutOcrEngineMode;
    direction?: 'auto' | 'h' | 'v';
    script?: 'tangut' | 'auto';
  },
): Promise<DualCollateResult> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/plates/${encodeURIComponent(filename)}/dual-ocr`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options || {}),
    },
  );
  return handleJson<DualCollateResult>(res);
}

export async function updateCollationColumnsBatchApi(
  bookId: string,
  updates: Array<{ colId: string; text: string }>,
): Promise<{
  ok: boolean;
  book: AncientBookEdition;
  updatedCount: number;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/columns-batch`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates }),
    },
  );
  return handleJson(res);
}

export interface CollationTexExportStats {
  folioCount: number;
  columnCount: number;
  tangutChars: number;
  glossCount: number;
  lineCount: number;
  byteLength: number;
}

export async function exportCollationTexApi(
  bookId: string,
  params: {
    scope: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute';
    folioNumber?: number;
    halfFilter?: 'both' | 'right' | 'left';
    includeGlosses?: boolean;
    includeSubText?: boolean;
    showExampleHeader?: boolean;
    pageBreakPerFolio?: boolean;
    standalone?: boolean;
    layoutStyle?: 'woodblock' | 'table' | 'horizontal' | 'leipzig';
    borderTheme?: 'black' | 'red' | 'bamboo';
    fontPreset?: 'auto' | 'macos' | 'overleaf' | 'babelstone';
    glossPkg?: 'expex' | 'gb4e';
    tangutFont?: string;
    cjkFont?: string;
    mainFont?: string;
    sourceName?: string;
    lines?: Array<{
      page?: number;
      vertical: boolean;
      bbox: [number, number, number, number];
      pageWidth?: number;
      pageHeight?: number;
      text: string;
    }>;
  },
): Promise<{
  ok: boolean;
  filename: string;
  tex: string;
  stats?: CollationTexExportStats;
  xelatexAvailable?: boolean;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/export-tex`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
  );
  return handleJson(res);
}

export async function exportCollationTxtApi(
  bookId: string,
  params: {
    scope?: 'folio' | 'book';
    folioNumber?: number;
    halfFilter?: 'both' | 'right' | 'left';
    showExampleHeader?: boolean;
    includeTranslation?: boolean;
    includeFolioHeaders?: boolean;
    columnGap?: number;
  },
): Promise<{
  ok: boolean;
  filename: string;
  txt: string;
  stats?: CollationTexExportStats;
}> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/export-txt`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
  );
  return handleJson(res);
}

export async function compileCollationTexPdfApi(
  bookId: string,
  params: { tex: string; filename?: string },
): Promise<{ blob: Blob; filename: string; compileMs?: number }> {
  const res = await fetch(
    `/api/collation/manuscripts/${encodeURIComponent(bookId)}/compile-tex-pdf`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
  );
  if (!res.ok) {
    let msg = `XeLaTeX 編譯失敗 (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) msg = errData.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') || '';
  const m = cd.match(/filename="([^"]+)"/i);
  const fallbackName = (params.filename || `${bookId}.tex`).replace(/\.tex$/i, '') + '.pdf';
  const msHeader = res.headers.get('X-Compile-Ms');
  const compileMs = msHeader ? Number(msHeader) : undefined;
  return {
    blob,
    filename: m?.[1] || fallbackName,
    compileMs: Number.isFinite(compileMs) ? compileMs : undefined,
  };
}

export async function fetchMorphemeConcordanceApi(params?: {
  lang?: string;
  q?: string;
  minCount?: number;
  divergentOnly?: boolean;
  limit?: number;
  offset?: number;
}): Promise<MorphemeConcordanceResponse> {
  const sp = new URLSearchParams();
  if (params?.lang) sp.set('lang', params.lang);
  if (params?.q) sp.set('q', params.q);
  if (params?.minCount) sp.set('minCount', String(params.minCount));
  if (params?.divergentOnly) sp.set('divergentOnly', '1');
  if (params?.limit) sp.set('limit', String(params.limit));
  if (params?.offset) sp.set('offset', String(params.offset));
  const res = await fetch(`/api/corpus/concordance?${sp.toString()}`);
  return handleJson<MorphemeConcordanceResponse>(res);
}

export async function fetchActiveReviewQueue(params?: {
  scope?: 'imported' | 'draft' | 'all';
  focus?: 'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain';
  source?: string;
  limit?: number;
}): Promise<ActiveReviewQueueResponse> {
  const sp = new URLSearchParams();
  if (params?.scope) sp.set('scope', params.scope);
  if (params?.focus) sp.set('focus', params.focus);
  if (params?.source) sp.set('source', params.source);
  if (params?.limit) sp.set('limit', String(params.limit));
  const res = await fetch(`/api/corpus/review-queue?${sp.toString()}`);
  return handleJson<ActiveReviewQueueResponse>(res);
}

export async function addCorpusInterpretationApi(
  key: string,
  payload: {
    scholar: string;
    citation?: string;
    targetForm?: string;
    reading?: string;
    stance: InterpretationStance;
    commentary: string;
  },
): Promise<{ ok: boolean; entry: GlossCorpusResponse['entries'][number] }> {
  const res = await fetch(`/api/corpus/${encodeURIComponent(key)}/interpretations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteCorpusInterpretationApi(
  key: string,
  interpId: string,
): Promise<{ ok: boolean; entry: GlossCorpusResponse['entries'][number] }> {
  const res = await fetch(
    `/api/corpus/${encodeURIComponent(key)}/interpretations/${encodeURIComponent(interpId)}`,
    { method: 'DELETE' },
  );
  return handleJson(res);
}

export async function fetchGrammarKb(): Promise<GrammarKbRecord> {
  const res = await fetch('/api/grammar-kb');
  const data = await handleJson<{ grammarKb: GrammarKbRecord }>(res);
  return data.grammarKb;
}

export async function saveGlossToCorpusApi(payload: {
  markdown: string;
  sourceDoc?: string;
  lang?: 'tangut' | 'tibetan' | 'sanskrit';
  status?: 'verified' | 'imported' | 'draft';
  engine?: string;
  reviewerNote?: string;
}): Promise<{ ok: boolean; savedCount: number; totalEntries: number; status: 'verified' | 'imported' | 'draft' }> {
  const res = await fetch('/api/corpus/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateGlossCorpusEntryApi(
  key: string,
  patch: {
    status?: 'verified' | 'imported' | 'draft';
    sourceDoc?: string;
    reviewerNote?: string;
    markdown?: string;
  },
): Promise<{ ok: boolean; entry: GlossCorpusResponse['entries'][number] }> {
  const res = await fetch(`/api/corpus/${encodeURIComponent(key)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return handleJson(res);
}

export async function deleteGlossCorpusEntryApi(key: string): Promise<{ ok: boolean; totalEntries: number }> {
  const res = await fetch(`/api/corpus/${encodeURIComponent(key)}`, {
    method: 'DELETE',
  });
  return handleJson(res);
}

export async function clearRuntimeGlossCacheApi(): Promise<{ ok: boolean; clearedCount: number }> {
  const res = await fetch('/api/corpus/clear-runtime-cache', { method: 'POST' });
  return handleJson(res);
}

