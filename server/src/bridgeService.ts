import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { extractText } from 'unpdf';
import {
  normalizeExtractedPdfTocText,
  parseBilingualMarkdown,
  parseGeminiPairOutput,
} from './bilingualParser.js';
import {
  getDataDir,
  getDocument,
  getPdfPath,
  getSettings,
  saveDocument,
} from './storage.js';
import { getStyleGuidePromptBlock } from './styleGuideService.js';
import type {
  BridgeTaskAction,
  BridgeTaskRecord,
  DocumentRecord,
  GeminiWebBatchPrompt,
  ParagraphItem,
} from './types.js';

function getQueuePath(): string {
  return path.join(getDataDir(), 'antigravity_queue.json');
}

function getTasksDir(): string {
  const dir = path.join(getDataDir(), 'bridge_tasks');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function listBridgeTasks(): BridgeTaskRecord[] {
  const p = getQueuePath();
  if (!fs.existsSync(p)) return [];
  try {
    const raw = JSON.parse(fs.readFileSync(p, 'utf-8'));
    return Array.isArray(raw) ? (raw as BridgeTaskRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveBridgeTasks(tasks: BridgeTaskRecord[]): void {
  const p = getQueuePath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(tasks, null, 2), 'utf-8');
}

export function getBridgeTask(id: string): BridgeTaskRecord | undefined {
  return listBridgeTasks().find((t) => t.id === id);
}

export function upsertBridgeTask(task: BridgeTaskRecord): BridgeTaskRecord {
  const tasks = listBridgeTasks();
  const idx = tasks.findIndex((t) => t.id === task.id);
  if (idx >= 0) {
    tasks[idx] = task;
  } else {
    tasks.unshift(task);
  }
  saveBridgeTasks(tasks);
  return task;
}

export function deleteBridgeTask(id: string): boolean {
  const tasks = listBridgeTasks();
  const next = tasks.filter((t) => t.id !== id);
  if (next.length === tasks.length) return false;
  saveBridgeTasks(next);
  const dir = path.join(getTasksDir(), id);
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // ignore
  }
  return true;
}

export interface ExtractedPage {
  page: number;
  text: string;
}

/**
 * Extracts text from every page of a PDF completely locally (0 API tokens!)
 * using pure-JS `unpdf` (works identically on Windows, macOS, and Linux).
 */
export async function extractPdfPagesWithUnpdf(pdfPath: string): Promise<ExtractedPage[]> {
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`找不到 PDF 檔案：${pdfPath}`);
  }
  const buf = fs.readFileSync(pdfPath);
  const extracted = await extractText(new Uint8Array(buf), { mergePages: false });
  const rawPages = Array.isArray(extracted.text)
    ? extracted.text
    : [String(extracted.text || '')];
  return rawPages.map((text, idx) => ({
    page: idx + 1,
    text: normalizeExtractedPdfTocText(String(text || '')),
  }));
}

/**
 * Extracts text from every page of a PDF completely locally (0 API tokens!)
 * using macOS native PDFKit via osascript JXA (synchronous, macOS only).
 */
export function extractPdfPagesLocally(pdfPath: string): ExtractedPage[] {
  if (process.platform !== 'darwin') {
    throw new Error('同步 PDFKit 提取僅適用於 macOS；請改用跨平台 extractPdfPagesLocallyAsync。');
  }
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`找不到 PDF 檔案：${pdfPath}`);
  }
  const tmpOut = path.join(os.tmpdir(), `vyutpatti_pdf_extract_${randomUUID()}.json`);
  const jxaScript = `
ObjC.import("PDFKit");
ObjC.import("Foundation");
const url = $.NSURL.fileURLWithPath(${JSON.stringify(pdfPath)});
const doc = $.PDFDocument.alloc.initWithURL(url);
if (!doc || doc.isNil()) { throw new Error("Failed to open PDF with PDFKit"); }
const n = doc.pageCount;
const pages = [];
for (let i = 0; i < n; i++) {
  const txt = ObjC.unwrap(doc.pageAtIndex(i).string) || "";
  pages.push({ page: i + 1, text: txt });
}
const out = JSON.stringify(pages);
$(out).writeToFileAtomicallyEncodingError(${JSON.stringify(tmpOut)}, true, $.NSUTF8StringEncoding, $());
`;
  try {
    execFileSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', jxaScript], {
      timeout: 30_000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const parsed = JSON.parse(fs.readFileSync(tmpOut, 'utf-8')) as ExtractedPage[];
    return parsed.map((p) => ({
      ...p,
      text: normalizeExtractedPdfTocText(p.text || ''),
    }));
  } finally {
    try {
      fs.unlinkSync(tmpOut);
    } catch {
      // ignore
    }
  }
}

/**
 * Cross-platform zero-token local PDF page extractor:
 * - macOS: uses native PDFKit first and falls back to `unpdf` if PDFKit fails.
 * - Windows / Linux: uses built-in pure-JS `unpdf` directly.
 */
export async function extractPdfPagesLocallyAsync(pdfPath: string): Promise<ExtractedPage[]> {
  if (!fs.existsSync(pdfPath)) {
    throw new Error(`找不到 PDF 檔案：${pdfPath}`);
  }
  if (process.platform === 'darwin') {
    try {
      return extractPdfPagesLocally(pdfPath);
    } catch {
      // fall through to cross-platform unpdf
    }
  }
  return extractPdfPagesWithUnpdf(pdfPath);
}

export function getBridgeCapabilities(): {
  platform: string;
  localPdfExtractSupported: boolean;
  localPdfExtractor: string;
  antigravityApiReachable: boolean;
  antigravityAddress?: string;
  dataDir: string;
  skillInstalled: boolean;
} {
  const lsAddr = process.env.ANTIGRAVITY_LS_ADDRESS?.trim();
  const csrf = process.env.ANTIGRAVITY_CSRF_TOKEN?.trim();
  const skillPath = path.join(os.homedir(), '.gemini', 'config', 'skills', 'vyutpatti-zero-token', 'SKILL.md');
  return {
    platform: process.platform,
    localPdfExtractSupported: true,
    localPdfExtractor: process.platform === 'darwin' ? 'macOS PDFKit + unpdf' : 'unpdf (Cross-Platform)',
    antigravityApiReachable: Boolean(lsAddr && csrf),
    antigravityAddress: lsAddr || undefined,
    dataDir: getDataDir(),
    skillInstalled: fs.existsSync(skillPath),
  };
}

function buildGeminiWebBatches(params: {
  title: string;
  instruction: string;
  pages: ExtractedPage[];
  pagesPerBatch?: number;
}): GeminiWebBatchPrompt[] {
  const step = Math.max(1, Math.min(12, params.pagesPerBatch || 5));
  const hmstBlock = getStyleGuidePromptBlock('translationAndFormatting');
  const isEn = (getSettings().appLanguage || 'zh') === 'en';
  const batches: GeminiWebBatchPrompt[] = [];

  for (let i = 0; i < params.pages.length; i += step) {
    const slice = params.pages.slice(i, i + step);
    const pStart = slice[0].page;
    const pEnd = slice[slice.length - 1].page;
    const label = isEn
      ? pStart === pEnd
        ? `Page ${pStart}`
        : `Pages ${pStart}–${pEnd}`
      : pStart === pEnd
        ? `第 ${pStart} 頁`
        : `第 ${pStart}–${pEnd} 頁`;
    const bodyText = slice
      .map((p) => `===== PAGE ${p.page} =====\n${p.text}`)
      .join('\n\n');

    const prompt = isEn
      ? `You are assisting Vyutpatti Scholarly Reader with "${params.title}" (${label}).
Strictly follow the user's instructions and Vyutpatti's bilingual markup format so the output can be pasted straight back into Vyutpatti.

[User Instructions]
${params.instruction}
${hmstBlock}

[Vyutpatti Strict Output Format — output directly without preamble or closing remarks]
Emit every heading, paragraph, quotation, and footnote in pairs with exact page="p. N".
**Important: Translate non-English source passages into rigorous academic English; if a paragraph is already in English, keep it verbatim in <<<SOURCE>>> and leave <<<TRANSLATION>>> empty.**

<<<PAIR kind="heading" level="2" page="p. ${pStart}">>>
<<<SOURCE>>>
Original heading
<<<TRANSLATION>>>
Scholarly English heading (leave empty if source is already English)
<<<END>>>

<<<PAIR kind="paragraph" page="p. ${pStart}">>>
<<<SOURCE>>>
Complete source text (preserve Sanskrit IAST, Tibetan Wylie/Unicode, Tangut Unicode, and inline [^N] footnote markers)
<<<TRANSLATION>>>
Scholarly English translation with matching [^N] markers (leave empty if source is already English)
<<<END>>>

<<<PAIR kind="footnote" noteId="1" noteType="footnote" page="p. ${pStart}">>>
<<<SOURCE>>>
[^1]: Complete original footnote
<<<TRANSLATION>>>
[^1]: Scholarly English footnote translation (leave empty if already English)
<<<END>>>

Source text for ${label}:
${bodyText}`
      : `你正在協助 Vyutpatti 學術閱讀器處理文獻《${params.title}》（${label}）。
請嚴格依照以下使用者要求與 Vyutpatti 雙語標記格式輸出，完成後我會直接貼回 Vyutpatti 自動解析入庫。

【使用者處理要求】
${params.instruction}
${hmstBlock}

【Vyutpatti 嚴格輸出格式（請直接輸出，不要加開場白或結尾說明）】
每一個標題、段落、引文、腳註都必須嚴格成對輸出，並在每個標籤標明原始頁碼 page="p. N"。
**重要：凡原文已是中文（無論簡體或繁體），一律原樣保留中文、絕不做簡繁轉換，將原中文置於 <<<SOURCE>>> 並將 <<<TRANSLATION>>> 留空即可；僅外語原文需翻譯為中文。**

<<<PAIR kind="heading" level="2" page="p. ${pStart}">>>
<<<SOURCE>>>
原文標題
<<<TRANSLATION>>>
對應中文標題（若原文已是中文則留空）
<<<END>>>

<<<PAIR kind="paragraph" page="p. ${pStart}">>>
<<<SOURCE>>>
完整原文（保留梵文 IAST、藏文 Wylie/Unicode、西夏文，正文腳註標記為 [^1]；中文原樣保留不轉繁簡）
<<<TRANSLATION>>>
外語原文之中文翻譯（對應處標記 [^1]；若原文已是中文則留空）
<<<END>>>

<<<PAIR kind="footnote" noteId="1" noteType="footnote" page="p. ${pStart}">>>
<<<SOURCE>>>
[^1]: 腳註完整原文
<<<TRANSLATION>>>
[^1]: 腳註中文翻譯（若原文已是中文則留空）
<<<END>>>

以下是 ${label} 原文內容：
${bodyText}`;

    batches.push({
      batchIndex: batches.length + 1,
      label,
      charCount: prompt.length,
      prompt,
      applied: false,
    });
  }
  return batches;
}

function buildAntigravityHandoffPrompt(params: {
  taskId: string;
  title: string;
  docId?: string;
  action: BridgeTaskAction;
  instruction: string;
  pagesJsonPath?: string;
  totalPages?: number;
  pageRange?: string;
}): string {
  const dataDir = getDataDir();
  return [
    `請使用 \`vyutpatti-zero-token\` skill 處理 Vyutpatti 零 Token 任務（不消耗我的 Gemini API Token）：`,
    `- **任務 ID**：\`${params.taskId}\``,
    `- **文檔標題**：${params.title}`,
    params.docId ? `- **文檔 ID**：\`${params.docId}\`` : '',
    `- **處理模式**：\`${params.action}\``,
    params.totalPages ? `- **頁數範圍**：${params.pageRange || `1–${params.totalPages}`}（共 ${params.totalPages} 頁）` : '',
    params.pagesJsonPath ? `- **已提取原文路徑**：\`${params.pagesJsonPath}\`` : '',
    `- **Vyutpatti 書庫路徑**：\`${dataDir}\``,
    `- **使用者具體要求**：${params.instruction}`,
    ``,
    `完成後請直接回寫至書庫的 \`doc.json\` 與 \`bilingual.md\`（若是 HMST 更新請同步更新 \`style_guide.json\`），並將 \`antigravity_queue.json\` 中此任務狀態標記為 \`completed\`。`,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function createZeroTokenTask(params: {
  docId?: string;
  title?: string;
  action: BridgeTaskAction;
  instruction: string;
  rawText?: string;
  uploadedPdfPath?: string;
  startPage?: number;
  endPage?: number;
  pagesPerBatch?: number;
}): Promise<BridgeTaskRecord> {
  const id = `bridge-${randomUUID().slice(0, 10)}`;
  const taskDir = path.join(getTasksDir(), id);
  fs.mkdirSync(taskDir, { recursive: true });

  let doc: DocumentRecord | null = null;
  if (params.docId) {
    doc = getDocument(params.docId);
  }
  const title = params.title?.trim() || doc?.title || '未命名文獻任務';
  let pages: ExtractedPage[] = [];
  let sourcePath: string | undefined = params.uploadedPdfPath;

  if (!sourcePath && doc) {
    const candidatePdf = getPdfPath(doc.id);
    if (candidatePdf && fs.existsSync(candidatePdf)) {
      sourcePath = candidatePdf;
    }
  }

  if (sourcePath && fs.existsSync(sourcePath) && sourcePath.toLowerCase().endsWith('.pdf')) {
    const allPages = await extractPdfPagesLocallyAsync(sourcePath);
    const s = Math.max(1, params.startPage || 1);
    const e = Math.min(allPages.length, params.endPage || allPages.length);
    pages = allPages.filter((p) => p.page >= s && p.page <= e);
  } else if (params.rawText?.trim()) {
    // Split plain text / Word text into ~3500-char virtual pages
    const raw = params.rawText.trim();
    const pageChunks = raw.split(/<!--\s*PAGE:[^>]+-->/i).filter((c) => c.trim());
    if (pageChunks.length > 1) {
      pages = pageChunks.map((text, idx) => ({ page: idx + 1, text: text.trim() }));
    } else {
      const size = 3500;
      for (let i = 0; i < raw.length; i += size) {
        pages.push({ page: pages.length + 1, text: raw.slice(i, i + size) });
      }
    }
  } else if (doc && doc.paragraphs.length > 0) {
    // Pack existing document paragraphs into ~10-paragraph batches
    const perGroup = 15;
    for (let i = 0; i < doc.paragraphs.length; i += perGroup) {
      const slice = doc.paragraphs.slice(i, i + perGroup);
      pages.push({
        page: pages.length + 1,
        text: slice
          .map((p) => `[§${p.index + 1}${p.pageRange ? ` ${p.pageRange}` : ''}]\n${p.source}${p.translation ? `\n--- 現行譯文 ---\n${p.translation}` : ''}`)
          .join('\n\n'),
      });
    }
  }

  const pagesJsonPath = path.join(taskDir, 'pages.json');
  fs.writeFileSync(pagesJsonPath, JSON.stringify(pages, null, 2), 'utf-8');

  const pageRange =
    pages.length > 0
      ? pages.length === 1
        ? `p. ${pages[0].page}`
        : `pp. ${pages[0].page}–${pages[pages.length - 1].page}`
      : undefined;

  const geminiWebBatches = buildGeminiWebBatches({
    title,
    instruction: params.instruction,
    pages,
    pagesPerBatch: params.pagesPerBatch || 5,
  });

  const antigravityPrompt = buildAntigravityHandoffPrompt({
    taskId: id,
    title,
    docId: doc?.id,
    action: params.action,
    instruction: params.instruction,
    pagesJsonPath,
    totalPages: pages.length,
    pageRange,
  });

  const now = new Date().toISOString();
  const task: BridgeTaskRecord = {
    id,
    title,
    docId: doc?.id,
    docTitle: doc?.title,
    action: params.action,
    instruction: params.instruction,
    status: 'pending',
    totalPages: pages.length,
    pageRange,
    sourcePath,
    pagesJsonPath,
    antigravityPrompt,
    geminiWebBatches,
    createdAt: now,
    updatedAt: now,
  };

  return upsertBridgeTask(task);
}

/**
 * Directly dispatches a task to the local Antigravity ConversationService if reachable.
 */
export async function dispatchTaskToAntigravity(taskId: string): Promise<{
  dispatched: boolean;
  conversationId?: string;
  message: string;
  task: BridgeTaskRecord;
}> {
  const task = getBridgeTask(taskId);
  if (!task) {
    throw new Error('找不到該零 Token 任務。');
  }

  const lsAddr = process.env.ANTIGRAVITY_LS_ADDRESS?.trim();
  const csrf = process.env.ANTIGRAVITY_CSRF_TOKEN?.trim();
  if (!lsAddr || !csrf) {
    return {
      dispatched: false,
      message:
        '目前 Vyutpatti 並非從 Antigravity 終端內部啟動，未偵測到本機 Antigravity API 通道。請點擊「複製 Antigravity 指令」並直接貼入您的 Antigravity 對話框，即可零 Token 全自動執行並回寫書庫！',
      task,
    };
  }

  const endpoint = `http://${lsAddr}/product.v1.ConversationService/CreateConversation`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Connect-Protocol-Version': '1',
      'x-antigravity-csrf-token': csrf,
    },
    body: JSON.stringify({
      title: `Vyutpatti 零 Token：${task.title.slice(0, 48)}`,
      model: 'inherit',
      tags: ['vyutpatti', 'zero-token'],
      prompt: [{ text: task.antigravityPrompt }],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => resp.statusText);
    return {
      dispatched: false,
      message: `呼叫本機 Antigravity 服務失敗（HTTP ${resp.status}）：${errText.slice(0, 160)}。請改用一鍵複製指令貼入 Antigravity。`,
      task,
    };
  }

  const data = (await resp.json()) as { conversation?: { id?: string } };
  const convId = data.conversation?.id;
  task.status = 'in_progress';
  task.antigravityConversationId = convId;
  task.updatedAt = new Date().toISOString();
  upsertBridgeTask(task);

  return {
    dispatched: true,
    conversationId: convId,
    message: '已直接派發新對話至 Antigravity 背景處理！完成後書庫將自動即時刷新。',
    task,
  };
}

/**
 * Parses text pasted back from Gemini Web (gemini.google.com) at 0 API tokens
 * and appends or replaces paragraphs in the target document (or creates a new doc).
 */
export function applyGeminiWebPasteToTask(params: {
  taskId: string;
  batchIndex?: number;
  pastedContent: string;
  mode: 'append' | 'replace';
}): { doc: DocumentRecord; addedCount: number; task: BridgeTaskRecord } {
  const task = getBridgeTask(params.taskId);
  if (!task) {
    throw new Error('找不到該零 Token 任務。');
  }

  const raw = params.pastedContent.trim();
  if (!raw) {
    throw new Error('貼上的內容為空，請先從 Gemini 網頁版複製回覆結果。');
  }

  let parsedItems: ParagraphItem[] = [];
  if (raw.includes('<<<PAIR')) {
    parsedItems = parseGeminiPairOutput(raw);
  }
  if (parsedItems.length === 0) {
    // Try JSON array fallback
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        const arr = JSON.parse(jsonMatch[0]) as Array<{
          kind?: ParagraphItem['kind'];
          headingLevel?: number;
          noteId?: string;
          noteType?: 'footnote' | 'endnote';
          pageRange?: string;
          source?: string;
          translation?: string;
        }>;
        if (Array.isArray(arr)) {
          parsedItems = arr
            .filter((x) => x && (x.source || x.translation))
            .map((x, i) => ({
              id: randomUUID(),
              index: i,
              kind: x.kind || 'paragraph',
              headingLevel: x.headingLevel,
              noteId: x.noteId,
              noteType: x.noteType,
              pageRange: x.pageRange,
              source: String(x.source || '').trim(),
              translation: String(x.translation || '').trim(),
            }));
        }
      } catch {
        // fall through to bilingual markdown parser
      }
    }
  }
  if (parsedItems.length === 0) {
    const mdParsed = parseBilingualMarkdown(raw);
    parsedItems = mdParsed.paragraphs;
  }

  if (parsedItems.length === 0) {
    throw new Error('無法從貼上的文字中解析出雙語段落，請確認 Gemini 回覆包含 <<<PAIR>>> 標記或中英交替段落。');
  }

  const now = new Date().toISOString();
  let doc: DocumentRecord | null = task.docId ? getDocument(task.docId) : null;
  if (!doc) {
    doc = {
      id: `bridge-doc-${randomUUID().slice(0, 10)}`,
      title: task.title,
      sourceLang: 'auto',
      domain: 'buddhist_philology',
      originType: 'markdown',
      createdAt: now,
      updatedAt: now,
      paragraphs: [],
    };
    task.docId = doc.id;
    task.docTitle = doc.title;
  }

  const nextParas: ParagraphItem[] =
    params.mode === 'replace'
      ? parsedItems.map((p, idx) => ({ ...p, index: idx }))
      : [
          ...doc.paragraphs,
          ...parsedItems.map((p, idx) => ({ ...p, index: doc!.paragraphs.length + idx })),
        ];

  doc.paragraphs = nextParas;
  doc.updatedAt = now;
  saveDocument(doc);

  if (typeof params.batchIndex === 'number') {
    const b = task.geminiWebBatches.find((x) => x.batchIndex === params.batchIndex);
    if (b) b.applied = true;
  }
  const allApplied =
    task.geminiWebBatches.length > 0 && task.geminiWebBatches.every((b) => b.applied);
  task.status = allApplied ? 'completed' : 'in_progress';
  if (allApplied) task.completedAt = now;
  task.resultSummary = `已透過 Gemini 網頁版零 Token 寫入 ${parsedItems.length} 段（文檔總計 ${nextParas.length} 段）`;
  task.updatedAt = now;
  upsertBridgeTask(task);

  return { doc, addedCount: parsedItems.length, task };
}
