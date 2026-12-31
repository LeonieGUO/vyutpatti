/**
 * Shared provenance classification (`verified` / `scholar-cited` / `machine` + model version)
 * and canonical entry-level academic citation generator for both the desktop React app (`client/`)
 * and the zero-install online GitHub Pages workbench (`docs/`).
 */

export type ProvenanceTier = 'verified' | 'scholar-cited' | 'machine';

export interface ProvenanceBadgeInfo {
  tier: ProvenanceTier;
  labelZh: string;
  labelEn: string;
  shortZh: string;
  shortEn: string;
  modelTag: string;
  tooltipZh: string;
  tooltipEn: string;
}

export interface ClassifyProvenanceInput {
  status?: string | null;
  model?: string | null;
  source?: string | null;
  isMachineGenerated?: boolean;
  hasScholarCitation?: boolean;
  isCurated?: boolean;
}

const MACHINE_MODEL_RE =
  /(?:^|[\s:/_-])(mlx-lora|vyutpatti-tangut|qwen|mixocr|ocr|v[234]\b|draft|llm|gemini|gpt|claude|deepseek|ollama)/i;

function looksLikeMachineModel(model: string): boolean {
  return Boolean(model && MACHINE_MODEL_RE.test(model));
}

export function classifyExampleProvenance(input: ClassifyProvenanceInput): ProvenanceBadgeInfo {
  const st = String(input.status || '').trim().toLowerCase();
  const rawModel = String(input.model || '').trim();
  const rawSource = String(input.source || '').trim();
  const inferredMachine =
    Boolean(input.isMachineGenerated) ||
    st === 'draft' ||
    st === 'machine' ||
    looksLikeMachineModel(rawModel);

  if (st === 'verified' || (!st && input.isCurated && !inferredMachine)) {
    return {
      tier: 'verified',
      labelZh: '已審定 Verified',
      labelEn: 'Verified',
      shortZh: '已審定',
      shortEn: 'Verified',
      modelTag: rawModel || '',
      tooltipZh: '經人工語文學審定，可作為正式研究與引證基準。',
      tooltipEn: 'Human philologically verified; suitable as a scholarly reference.',
    };
  }

  if (
    !inferredMachine &&
    (st === 'imported' ||
      st === 'scholarly' ||
      st === 'scholar-cited' ||
      Boolean(input.hasScholarCitation))
  ) {
    const tag = rawSource || rawModel || 'Scholar';
    return {
      tier: 'scholar-cited',
      labelZh: '學者引文 Scholar-cited',
      labelEn: 'Scholar-cited',
      shortZh: '學者引文',
      shortEn: 'Scholar-cited',
      modelTag: tag,
      tooltipZh: '摘錄自已發表學術文獻或權威辭書引文，建議核對原刊頁碼。',
      tooltipEn: 'Excerpted from published scholarly literature or dictionary citations; verify against the original edition.',
    };
  }

  const modelTag = rawModel || 'V4 MLX';
  return {
    tier: 'machine',
    labelZh: `機器預標註 Machine · ${modelTag}`,
    labelEn: `Machine · ${modelTag}`,
    shortZh: `機器 · ${modelTag}`,
    shortEn: `Machine · ${modelTag}`,
    modelTag,
    tooltipZh: `由自動模型／規則管線（${modelTag}）生成之初稿，尚未經人工語文學審定，引用前請人工核校。`,
    tooltipEn: `Automatically generated draft (${modelTag}); not human-verified. Proofread carefully before scholarly citation.`,
  };
}

export type CitationResourceKind =
  | 'han'
  | 'li'
  | 'buddhist'
  | 'verb'
  | 'wenhai'
  | 'catalog'
  | 'ancient-book';

export interface EntryCitationInput {
  kind: CitationResourceKind;
  headword?: string;
  entryId?: string | number;
  page?: string;
  sourceLabel?: string;
  title?: string;
  datasetVersion?: string;
  appVersion?: string;
  hashFragment?: string;
  accessDate?: string;
}

export interface EntryCitationResult {
  stableId: string;
  permalink: string;
  plainTextEn: string;
  plainTextZh: string;
  bibtex: string;
}

const BASE_WEB_URL = 'https://leonieguo.github.io/vyutpatti/';

function slugifyIdPart(raw: string): string {
  const s = String(raw || '').trim();
  if (!s) return 'unknown';
  const cp = s.codePointAt(0);
  if (cp !== undefined && cp >= 0x17000 && cp <= 0x18fff) {
    return Array.from(s)
      .slice(0, 6)
      .map((ch) => 'U+' + (ch.codePointAt(0) || 0).toString(16).toUpperCase())
      .join('_');
  }
  return s
    .replace(/\s+/g, '-')
    .replace(/[^A-Za-z0-9._+-]/g, '')
    .slice(0, 48) || 'entry';
}

function isoToday(override?: string): string {
  if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return override;
  try {
    return new Date().toISOString().slice(0, 10);
  } catch {
    return '2026-12-29';
  }
}

export function buildEntryCitation(input: EntryCitationInput): EntryCitationResult {
  const appVer = input.appVersion || '1.55.0';
  const dsVer = input.datasetVersion || `v${appVer}`;
  const today = isoToday(input.accessDate);
  const hw = String(input.headword || '').trim();
  const page = String(input.page || '').trim();
  const entryIdRaw = input.entryId != null ? String(input.entryId).trim() : '';

  let prefix = 'vyutpatti';
  let workEn = 'Vyutpatti Digital Philology Workbench';
  let workZh = 'Vyutpatti 西夏語文學工作台';
  let hash = input.hashFragment || '#lexicon';

  switch (input.kind) {
    case 'han':
      prefix = 'vyutpatti:han';
      workEn = 'Han Xiaomang (韓小忙), Xixiawen Cidian (《西夏文詞典》, 2021)';
      workZh = '韓小忙《西夏文詞典》（2021）';
      hash = input.hashFragment || (hw ? `#lexicon?q=${encodeURIComponent(hw)}` : '#lexicon');
      break;
    case 'li':
      prefix = 'vyutpatti:li';
      workEn = 'Li Fanwen (李範文), Jianming Xia-Han Zidian (《簡明夏漢字典》, 2012)';
      workZh = '李範文《簡明夏漢字典》（2012）';
      hash = input.hashFragment || (hw ? `#lexicon?q=${encodeURIComponent(hw)}` : '#lexicon');
      break;
    case 'buddhist':
      prefix = 'vyutpatti:buddhist';
      workEn = `Vyutpatti Tangut Buddhist Lexicon (${dsVer})`;
      workZh = `Vyutpatti《西夏語佛教詞彙庫》（${dsVer}）`;
      hash = input.hashFragment || (hw ? `#lexicon?tab=buddhist&q=${encodeURIComponent(hw)}` : '#lexicon?tab=buddhist');
      break;
    case 'verb':
      prefix = 'vyutpatti:verb';
      workEn = `Vyutpatti Tangut Verbinator (${dsVer})`;
      workZh = `Vyutpatti《西夏語動詞檢索 Verbinator》（${dsVer}）`;
      hash = input.hashFragment || (hw ? `#lexicon?tab=verbinator&q=${encodeURIComponent(hw)}` : '#lexicon?tab=verbinator');
      break;
    case 'wenhai':
      prefix = 'vyutpatti:wenhai';
      workEn = 'Wenhai (《文海》) Index via BabelStone & Vyutpatti';
      workZh = '《文海》檢索索引（據 BabelStone / Vyutpatti）';
      hash = input.hashFragment || (hw ? `#lexicon?tab=wenhai&q=${encodeURIComponent(hw)}` : '#lexicon?tab=wenhai');
      break;
    case 'catalog':
      prefix = 'vyutpatti:catalog';
      workEn = input.sourceLabel
        ? `Extant Tangut Manuscript Catalogs (${input.sourceLabel})`
        : 'Vyutpatti Unified Extant Tangut Manuscript Catalogs';
      workZh = input.sourceLabel
        ? `存世西夏文獻檢索（${input.sourceLabel}）`
        : 'Vyutpatti 存世西夏文獻檢索';
      hash = input.hashFragment || (entryIdRaw ? `#catalog?q=${encodeURIComponent(entryIdRaw)}` : '#catalog');
      break;
    case 'ancient-book':
      prefix = 'vyutpatti:edition';
      workEn = input.title ? `Vyutpatti Digital Edition: ${input.title}` : 'Vyutpatti Vertical Woodblock Edition';
      workZh = input.title ? `Vyutpatti 古籍豎排數位本：${input.title}` : 'Vyutpatti 古籍豎排數位本';
      hash = input.hashFragment || '#corpus?tab=ancient';
      break;
  }

  const keyPart = entryIdRaw ? slugifyIdPart(entryIdRaw) : slugifyIdPart(hw || input.title || 'item');
  const stableId = `${prefix}:${keyPart}`;
  const permalink = `${BASE_WEB_URL}${hash.startsWith('#') ? hash : '#' + hash}`;

  const locEn = [
    hw ? `s.v. "${hw}"` : input.title ? `"${input.title}"` : '',
    entryIdRaw ? `entry ${entryIdRaw}` : '',
    page ? `p. ${page}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  const locZh = [
    hw ? `「${hw}」條` : input.title ? `《${input.title}》` : '',
    entryIdRaw ? `編號 ${entryIdRaw}` : '',
    page ? `${page}` : '',
  ]
    .filter(Boolean)
    .join('，');

  const plainTextEn = `${workEn}${locEn ? ', ' + locEn : ''}. Indexed in Vyutpatti (${dsVer}, software DOI: 10.5281/zenodo.25386035), ID: ${stableId}, ${permalink} (accessed ${today}).`;
  const plainTextZh = `${workZh}${locZh ? '，' + locZh : ''}。引自 Vyutpatti（${dsVer}，DOI: 10.5281/zenodo.25386035），穩定編號 ${stableId}，${permalink}（檢索日期：${today}）。`;

  const bibKey = `vyutpatti_${input.kind.replace(/[^a-z0-9]/gi, '_')}_${keyPart.replace(/[^a-z0-9]/gi, '').slice(0, 20) || 'entry'}`;
  const bibtex = [
    `@misc{${bibKey},`,
    `  title        = {${workEn}${locEn ? ` (${locEn})` : ''}},`,
    `  howpublished = {Vyutpatti Digital Philology Workbench (${dsVer}), ID: ${stableId}},`,
    `  url          = {${permalink}},`,
    `  doi          = {10.5281/zenodo.25386035},`,
    `  note         = {Accessed: ${today}}`,
    `}`,
  ].join('\n');

  return {
    stableId,
    permalink,
    plainTextEn,
    plainTextZh,
    bibtex,
  };
}

export function buildErratumUrl(input: EntryCitationInput): string {
  const cite = buildEntryCitation(input);
  const label = String(input.headword || input.entryId || input.title || '').trim();
  const params = new URLSearchParams({
    template: 'lexicon-erratum.yml',
    title: `[Erratum] ${label || cite.stableId}`,
    entry_id: cite.stableId,
    headword: label,
  });
  return `https://github.com/LeonieGUO/vyutpatti/issues/new?${params.toString()}`;
}
