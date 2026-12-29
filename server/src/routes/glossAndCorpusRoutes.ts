import { Router } from 'express';
import { type RouteContext, initSse, sendSse } from './context.js';
import { optionalEnum, optionalNumber, optionalString, requireString, respondValidationError } from '../validation.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { FlagrainCursiveMode } from '../flagrainOcrService.js';
import { exportDualOcrLinesToTex, getVyutpattiOcrStatus, runTangutDualCollateOcr, saveCollationFeedback, type CollationFeedbackLine, type DualOcrTexLineInput, type TangutOcrEngineMode } from '../vyutpattiOcrService.js';
import { generateLeipzigGloss, getGlossCapabilities, preprocessWithVakbod, runVakbodOcrOnly, streamGenerateLeipzigGloss, type GlossLang } from '../glossService.js';
import { listActiveReviewQueue, listGlossCorpus, listMorphemeConcordance, type CorpusVerificationStatus } from '../grammarKbService.js';
import { getParallelEdition, listParallelEditions } from '../parallelEditionService.js';
import { deleteCustomAncientBook, extractTextForAncientBook, getAncientBookById, listAncientBooks, saveCustomAncientBook, updateAncientBookColumn, updateAncientBookColumnsBatch, type AncientBookEdition } from '../ancientBookService.js';
import { buildManuscriptCollationTexWithMeta, buildManuscriptCollationTxtWithMeta, compileTexSourceToPdf, computeTexStats, findXelatexBinary, getCollationManuscriptDetail, listCollationManuscripts, resolvePlateFilePath, uploadManuscriptPlates, type ManuscriptTexBorderTheme, type ManuscriptTexFontPreset, type ManuscriptTexLayoutStyle } from '../manuscriptCollationService.js';
import { getDocument, getSettings, saveDocument } from '../storage.js';
export function createGlossAndCorpusRouter(ctx: RouteContext): Router {
  const router = Router();
  // --- Leipzig Gloss & VākBod OCR-Only Bridge (Zero DharmaMitra Query APIs, Low-Token Gemini) ---
  router.get('/api/gloss/capabilities', (_req, res) => {
    res.json(getGlossCapabilities());
  });

  router.get('/api/vyutpatti-ocr/status', (_req, res) => {
    res.json(getVyutpattiOcrStatus());
  });

  router.post('/api/gloss/ocr', ctx.upload.single('file'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: '請上傳 PDF 或圖片檔案。' });
      return;
    }
    const rawLang = String(req.body?.lang || 'auto').toLowerCase();
    const lang: GlossLang =
      rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
    const rawCursive = String(req.body?.cursiveMode || 'auto').toLowerCase();
    const cursiveMode: FlagrainCursiveMode =
      rawCursive === 'cursive' || rawCursive === 'off' ? rawCursive : 'auto';
    const rawEngine = String(req.body?.tangutEngine || 'vyutpatti').toLowerCase();
    const tangutEngine: TangutOcrEngineMode =
      rawEngine === 'dual' || rawEngine === 'mixocr' ? rawEngine : 'vyutpatti';
    try {
      const result = await runVakbodOcrOnly({
        buffer: req.file.buffer,
        filename: req.file.originalname || 'upload.png',
        lang,
        cursiveMode,
        tangutEngine,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'VākBod OCR 執行失敗。',
      });
    }
  });

  router.post('/api/gloss/ocr-collate', ctx.upload.single('file'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: '請上傳西夏文 PDF 或圖片檔案。' });
      return;
    }
    const rawMode = String(req.body?.mode || 'dual').toLowerCase();
    const mode: TangutOcrEngineMode =
      rawMode === 'vyutpatti' || rawMode === 'mixocr' ? rawMode : 'dual';
    const rawDir = String(req.body?.direction || 'auto').toLowerCase();
    const direction: 'auto' | 'h' | 'v' =
      rawDir === 'h' || rawDir === 'v' ? rawDir : 'auto';
    const rawScript = String(req.body?.script || 'tangut').toLowerCase();
    const script: 'tangut' | 'auto' = rawScript === 'auto' ? 'auto' : 'tangut';
    try {
      const result = await runTangutDualCollateOcr({
        buffer: req.file.buffer,
        filename: req.file.originalname || 'upload.png',
        mode,
        direction,
        script,
        includeCrops: true,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '雙引擎西夏文機器校勘失敗。',
      });
    }
  });

  router.post('/api/gloss/ocr-collate/save-feedback', (req, res) => {
    const sourceName = String(req.body?.sourceName || 'upload');
    const rawLines = Array.isArray(req.body?.lines) ? (req.body.lines as CollationFeedbackLine[]) : [];
    if (rawLines.length === 0) {
      res.status(400).json({ error: '沒有可儲存的校對行資料。' });
      return;
    }
    try {
      const saved = saveCollationFeedback({ sourceName, lines: rawLines });
      res.json({ ok: true, ...saved });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '儲存本機私密校對集失敗。',
      });
    }
  });

  router.post('/api/gloss/translit', async (req, res) => {
    const text = String(req.body?.text || '');
    const rawLang = String(req.body?.lang || 'auto').toLowerCase();
    const lang: GlossLang =
      rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
    try {
      const result = await preprocessWithVakbod(text, lang);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '本機轉寫處理失敗。',
      });
    }
  });

  router.post('/api/gloss/generate', async (req, res) => {
    let text: string;
    let lang: GlossLang;
    let model: string;
    let exampleStartNum: number | undefined;
    try {
      text = requireString(req.body, 'text', {
        maxLength: 200_000,
        message: '請先輸入或 OCR 擷取梵語、藏語或西夏語文本。',
      });
      const rawLang = (optionalString(req.body, 'lang', { maxLength: 24 }) || 'auto').toLowerCase();
      lang =
        (optionalEnum({ lang: rawLang }, 'lang', ['auto', 'tibetan', 'sanskrit', 'tangut']) as GlossLang | undefined) ||
        'auto';
      const settings = getSettings();
      model =
        optionalString(req.body, 'model', { maxLength: 120 }) ||
        settings.translationModel ||
        'gemini-4-neon';
      const rawStart = optionalNumber(req.body, 'exampleStartNum', { min: 1, max: 100_000 });
      exampleStartNum = rawStart !== undefined ? Math.round(rawStart) : undefined;
    } catch (err) {
      if (respondValidationError(res, err)) return;
      throw err;
    }
    const includeSyntaxNote = Boolean(req.body?.includeSyntaxNote);

    try {
      const result = await generateLeipzigGloss({
        text,
        lang,
        model,
        includeSyntaxNote,
        exampleStartNum,
        label: `工作台萊比錫標註 (${lang})`,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gemini 萊比錫標註失敗。',
      });
    }
  });

  router.post('/api/gloss/generate-stream', async (req, res) => {
    const text = String(req.body?.text || '').trim();
    if (!text) {
      res.status(400).json({ error: '請先輸入或 OCR 擷取梵語、藏語或西夏語文本。' });
      return;
    }
    const rawLang = String(req.body?.lang || 'auto').toLowerCase();
    const lang: GlossLang =
      rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
    const settings = getSettings();
    const model =
      (typeof req.body?.model === 'string' && req.body.model.trim()) ||
      settings.translationModel ||
      'gemini-4-neon';
    const includeSyntaxNote = Boolean(req.body?.includeSyntaxNote);
    const forceRefresh = Boolean(req.body?.forceRefresh);
    const preferAccountOAuth = Boolean(req.body?.preferAccountOAuth);
    const exampleStartNum =
      typeof req.body?.exampleStartNum === 'number' && Number.isFinite(req.body.exampleStartNum)
        ? Math.max(1, Math.round(req.body.exampleStartNum))
        : undefined;

    initSse(res);
    try {
      const result = await streamGenerateLeipzigGloss({
        text,
        lang,
        model,
        includeSyntaxNote,
        exampleStartNum,
        forceRefresh,
        preferAccountOAuth,
        label: `工作台萊比錫標註 (${lang})`,
        onStatus: (message) => sendSse(res, 'status', { message }),
        onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
      });
      sendSse(res, 'done', result);
    } catch (err) {
      sendSse(res, 'error', {
        error: err instanceof Error ? err.message : 'Gemini 萊比錫標註失敗。',
      });
    } finally {
      res.end();
    }
  });

  router.post('/api/documents/:id/paragraphs/:pid/leipzig-gloss', async (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const para = doc.paragraphs.find((p) => p.id === req.params.pid);
    if (!para) {
      res.status(404).json({ error: '找不到此段落。' });
      return;
    }

    const selectedText = typeof req.body?.selectedText === 'string' ? req.body.selectedText.trim() : '';
    const targetText = selectedText || para.source || para.translation;
    if (!targetText.trim()) {
      res.status(400).json({ error: '此段落沒有可標註的原文內容。' });
      return;
    }

    const rawLang = String(req.body?.lang || 'auto').toLowerCase();
    const lang: GlossLang =
      rawLang === 'tibetan' || rawLang === 'sanskrit' || rawLang === 'tangut' ? rawLang : 'auto';
    const settings = getSettings();
    const model =
      (typeof req.body?.model === 'string' && req.body.model.trim()) ||
      settings.translationModel ||
      'gemini-4-neon';
    const includeSyntaxNote = Boolean(req.body?.includeSyntaxNote);

    try {
      const result = await generateLeipzigGloss({
        text: targetText,
        lang,
        model,
        includeSyntaxNote,
        label: `${doc.title.slice(0, 24)} · §${para.index + 1}`,
      });

      // Persist inline Leipzig gloss directly on the paragraph (append if user glossed a second selection)
      para.glossMarkdown =
        selectedText && para.glossMarkdown && !req.body?.replace
          ? `${para.glossMarkdown.trim()}\n\n${result.markdown}`
          : result.markdown;
      const isVerifiedCacheHit =
        result.engineUsed === 'cache' && result.cacheStatus === 'verified';
      para.glossVerified = isVerifiedCacheHit;
      para.glossVerifiedAt = isVerifiedCacheHit ? new Date().toISOString() : undefined;
      saveDocument(doc);

      res.json({
        paragraph: para,
        ...result,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '段落萊比錫標註失敗。',
      });
    }
  });

  // --- Built-in Philological Grammar Knowledge Base & Gloss Corpus ---
  router.get('/api/corpus', (req, res) => {
    try {
      const lang = typeof req.query.lang === 'string' ? req.query.lang : 'tangut';
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const source = typeof req.query.source === 'string' ? req.query.source : 'all';
      const rawStatus = typeof req.query.status === 'string' ? req.query.status : 'all';
      const status: 'all' | CorpusVerificationStatus =
        rawStatus === 'verified' || rawStatus === 'imported' || rawStatus === 'draft'
          ? rawStatus
          : 'all';
      const hasApparatus = req.query.hasApparatus === '1' || req.query.hasApparatus === 'true';
      const hasParallels = req.query.hasParallels === '1' || req.query.hasParallels === 'true';
      const limit = Number(req.query.limit) || 40;
      const offset = Number(req.query.offset) || 0;
      const data = listGlossCorpus({ lang, query, source, status, hasApparatus, hasParallels, limit, offset });
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取語料庫。' });
    }
  });

  router.get('/api/parallel-editions', (_req, res) => {
    try {
      res.json({ editions: listParallelEditions() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取多語勘同語料列表。' });
    }
  });

  router.get('/api/parallel-editions/:id', (req, res) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const rawFilter = typeof req.query.filter === 'string' ? req.query.filter : 'all';
      const filter: 'all' | 'collated' | 'trilingual' | 'notes' =
        rawFilter === 'collated' || rawFilter === 'trilingual' || rawFilter === 'notes'
          ? rawFilter
          : 'all';
      const section = typeof req.query.section === 'string' ? req.query.section : 'all';
      const limit = Number(req.query.limit) || 80;
      const offset = Number(req.query.offset) || 0;
      const data = getParallelEdition(req.params.id, { query, filter, section, limit, offset });
      if (!data) {
        res.status(404).json({ error: '找不到指定的多語勘同文本。' });
        return;
      }
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取多語勘同文本。' });
    }
  });

  router.get('/api/ancient-books', (_req, res) => {
    try {
      res.json({ books: listAncientBooks() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取古籍豎排典籍列表。' });
    }
  });

  router.post('/api/ancient-books/extract-text', ctx.upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: '請選擇要匯入的檔案（支援 .txt、.md、.docx、.doc、.pdf、.csv、.json）。' });
        return;
      }
      const decodedName = Buffer.from(req.file.originalname || 'transcription.txt', 'latin1').toString('utf8');
      const finalName = /[\u4e00-\u9fff\u{17000}-\u{18DFF}]/u.test(decodedName)
        ? decodedName
        : req.file.originalname || 'transcription.txt';
      const extracted = await extractTextForAncientBook(req.file.buffer, finalName);
      if (!extracted.text) {
        res.status(422).json({
          error:
            extracted.ext === '.pdf'
              ? '此 PDF 未包含可提取的文字層（可能為純掃描圖版），請先使用 OCR 辨識後再匯入錄文。'
              : '檔案中未偵測到可用文字內容。',
        });
        return;
      }
      res.json(extracted);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '檔案文字提取失敗，請確認檔案格式是否完整。',
      });
    }
  });

  router.post('/api/ancient-books', (req, res) => {
    try {
      const payload = req.body as AncientBookEdition | { book?: AncientBookEdition };
      const book = (payload && 'book' in payload && payload.book ? payload.book : payload) as AncientBookEdition;
      if (!book || !Array.isArray(book.folios) || book.folios.length === 0) {
        res.status(400).json({ error: '排印內容不能為空，請至少輸入一行錄文再儲存。' });
        return;
      }
      const saved = saveCustomAncientBook(book);
      res.json({ book: saved, books: listAncientBooks() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '儲存自訂古籍豎排本失敗。' });
    }
  });

  router.delete('/api/ancient-books/:id', (req, res) => {
    try {
      const result = deleteCustomAncientBook(req.params.id);
      if (!result.deleted) {
        res.status(404).json({ error: '找不到指定的自訂古籍排印本（內建典籍不可刪除）。' });
        return;
      }
      res.json({ ok: true, books: listAncientBooks() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '刪除自訂古籍排印本失敗。' });
    }
  });

  router.get('/api/ancient-books/:id', (req, res) => {
    try {
      const book = getAncientBookById(req.params.id);
      if (!book) {
        res.status(404).json({ error: '找不到指定的古籍豎排典籍。' });
        return;
      }
      res.json({ book });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取古籍豎排典籍。' });
    }
  });

  // =============================================================================
  // Plate Collation Workbench (圖版對校 — Local Plates + Vertical + Leipzig)
  // =============================================================================

  router.get('/api/collation/manuscripts', (_req, res) => {
    try {
      res.json({ manuscripts: listCollationManuscripts() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '無法讀取圖版對校目錄。',
      });
    }
  });

  router.get('/api/collation/manuscripts/:bookId', (req, res) => {
    try {
      const detail = getCollationManuscriptDetail(req.params.bookId);
      if (!detail) {
        res.status(404).json({ error: '找不到指定的古籍典籍。' });
        return;
      }
      res.json(detail);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '無法載入原件圖版與豎排錄文。',
      });
    }
  });

  router.get('/api/collation/plates/:bookId/:filename', (req, res) => {
    try {
      const filePath = resolvePlateFilePath(req.params.bookId, req.params.filename);
      if (!filePath) {
        res.status(404).json({ error: '找不到對應的原件圖版影像。' });
        return;
      }
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.sendFile(filePath);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '圖版影像讀取失敗。',
      });
    }
  });

  router.put('/api/collation/manuscripts/:bookId/columns/:colId', (req, res) => {
    try {
      const body = (req.body || {}) as {
        text?: string;
        subText?: string;
        label?: string;
        folioRef?: string;
      };
      const result = updateAncientBookColumn(req.params.bookId, req.params.colId, {
        text: typeof body.text === 'string' ? body.text : undefined,
        subText: typeof body.subText === 'string' ? body.subText : undefined,
        label: typeof body.label === 'string' ? body.label : undefined,
        folioRef: typeof body.folioRef === 'string' ? body.folioRef : undefined,
      });
      if (!result) {
        res.status(404).json({ error: '找不到指定的古籍列次。' });
        return;
      }
      res.json({ ok: true, book: result.book, column: result.column });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '儲存對校列次失敗。',
      });
    }
  });

  router.post('/api/collation/manuscripts/:bookId/plates', ctx.upload.array('files', 120), async (req, res) => {
    try {
      const uploaded = Array.isArray(req.files) ? req.files : [];
      if (uploaded.length === 0) {
        res.status(400).json({ error: '請選擇原件圖版 PDF 或圖片檔（JPG/PNG/WebP）。' });
        return;
      }
      const startFolio = Number(req.body?.startFolio) || 1;
      const replaceExisting = req.body?.replaceExisting !== 'false' && req.body?.replaceExisting !== '0';
      const manifest = await uploadManuscriptPlates(
        req.params.bookId,
        uploaded.map((f) => ({
          buffer: f.buffer,
          originalname: Buffer.from(f.originalname || 'plate.jpg', 'latin1').toString('utf8'),
          mimetype: f.mimetype,
        })),
        { startFolio, replaceExisting },
      );
      res.json({ ok: true, manifest, manuscripts: listCollationManuscripts() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '原件圖版匯入失敗。',
      });
    }
  });

  router.put('/api/collation/manuscripts/:bookId/columns-batch', (req, res) => {
    try {
      const rawUpdates = Array.isArray(req.body?.updates)
        ? (req.body.updates as Array<{ colId: string; text: string }>)
        : [];
      if (rawUpdates.length === 0) {
        res.status(400).json({ error: '請提供至少一筆需要更新的列次。' });
        return;
      }
      const result = updateAncientBookColumnsBatch(req.params.bookId, rawUpdates);
      if (!result) {
        res.status(404).json({ error: '找不到指定的典籍或列次。' });
        return;
      }
      res.json({ ok: true, book: result.book, updatedCount: result.updatedCount });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '批次寫回豎排列次失敗。',
      });
    }
  });

  router.post('/api/collation/manuscripts/:bookId/plates/:filename/dual-ocr', async (req, res) => {
    try {
      const filePath = resolvePlateFilePath(req.params.bookId, req.params.filename);
      if (!filePath) {
        res.status(404).json({ error: '找不到對應的原件圖版檔案。' });
        return;
      }
      const rawMode = String(req.body?.mode || 'dual').toLowerCase();
      const mode: TangutOcrEngineMode =
        rawMode === 'vyutpatti' || rawMode === 'mixocr' ? rawMode : 'dual';
      const rawDir = String(req.body?.direction || 'v').toLowerCase();
      const direction: 'auto' | 'h' | 'v' =
        rawDir === 'h' || rawDir === 'auto' ? rawDir : 'v';
      const rawScript = String(req.body?.script || 'tangut').toLowerCase();
      const script: 'tangut' | 'auto' = rawScript === 'auto' ? 'auto' : 'tangut';
      const buffer = fs.readFileSync(filePath);
      const result = await runTangutDualCollateOcr({
        buffer,
        filename: path.basename(filePath),
        mode,
        direction,
        script,
        includeCrops: true,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '圖版雙引擎西夏文機器校勘失敗。',
      });
    }
  });

  router.post('/api/collation/manuscripts/:bookId/export-tex', async (req, res) => {
    try {
      const detail = getCollationManuscriptDetail(req.params.bookId);
      if (!detail) {
        res.status(404).json({ error: '找不到指定的古籍典籍。' });
        return;
      }
      const body = (req.body || {}) as {
        scope?: 'folio' | 'book' | 'dual-ocr-flow' | 'dual-ocr-absolute';
        folioNumber?: number;
        halfFilter?: 'both' | 'right' | 'left';
        includeGlosses?: boolean;
        includeSubText?: boolean;
        showExampleHeader?: boolean;
        pageBreakPerFolio?: boolean;
        standalone?: boolean;
        layoutStyle?: ManuscriptTexLayoutStyle;
        borderTheme?: ManuscriptTexBorderTheme;
        fontPreset?: ManuscriptTexFontPreset;
        glossPkg?: 'expex' | 'gb4e';
        tangutFont?: string;
        cjkFont?: string;
        mainFont?: string;
        sourceName?: string;
        lines?: DualOcrTexLineInput[];
      };
      const scope = body.scope || 'folio';
      const glossPkg: 'expex' | 'gb4e' = body.glossPkg === 'gb4e' ? 'gb4e' : 'expex';
      const safeBookId = detail.book.id.replace(/[^a-zA-Z0-9._-]/g, '_');
      const xelatexAvailable = Boolean(findXelatexBinary());

      if (scope === 'dual-ocr-flow' || scope === 'dual-ocr-absolute') {
        const lines = Array.isArray(body.lines) ? body.lines : [];
        if (lines.length === 0) {
          res.status(400).json({ error: '沒有可匯出的雙引擎 OCR 行資料。' });
          return;
        }
        const layoutMode = scope === 'dual-ocr-absolute' ? 'absolute' : 'flow';
        const tex = await exportDualOcrLinesToTex({
          sourceName: body.sourceName || safeBookId,
          title: `${detail.book.title}${body.folioNumber ? ` · 第${body.folioNumber}葉` : ''}`,
          layoutMode,
          glossPkg,
          tangutFont: body.tangutFont,
          cjkFont: body.cjkFont,
          mainFont: body.mainFont,
          standalone: body.standalone !== false,
          lines,
        });
        const suffix = layoutMode === 'absolute' ? 'abs' : 'ocr';
        res.json({
          ok: true,
          filename: `${safeBookId}_f${body.folioNumber || 1}_${suffix}.tex`,
          tex,
          stats: computeTexStats(tex, 1, lines.length, 0),
          xelatexAvailable,
        });
        return;
      }

      const layoutStyle: ManuscriptTexLayoutStyle =
        body.layoutStyle === 'table' || body.layoutStyle === 'horizontal' || body.layoutStyle === 'leipzig'
          ? body.layoutStyle
          : 'woodblock';
      const needGlosses = layoutStyle === 'leipzig' || body.includeGlosses !== false;

      const glossEntries = needGlosses
        ? listGlossCorpus({ lang: 'tangut', source: detail.book.sourceDoc, limit: 5000 }).entries.map((e) => ({
            key: e.key,
            glossMarkdown: e.markdown,
            location: e.key,
          }))
        : [];

      const { tex, stats } = buildManuscriptCollationTexWithMeta({
        book: detail.book,
        scope: scope === 'book' ? 'book' : 'folio',
        folioNumber: typeof body.folioNumber === 'number' ? body.folioNumber : undefined,
        halfFilter: body.halfFilter === 'right' || body.halfFilter === 'left' ? body.halfFilter : 'both',
        includeGlosses: needGlosses,
        includeSubText: body.includeSubText !== false,
        showExampleHeader: body.showExampleHeader !== false,
        pageBreakPerFolio: typeof body.pageBreakPerFolio === 'boolean' ? body.pageBreakPerFolio : undefined,
        standalone: body.standalone !== false,
        layoutStyle,
        borderTheme:
          body.borderTheme === 'red' || body.borderTheme === 'bamboo' ? body.borderTheme : 'black',
        fontPreset:
          body.fontPreset === 'macos' || body.fontPreset === 'overleaf' || body.fontPreset === 'babelstone'
            ? body.fontPreset
            : 'auto',
        glossEntries,
        glossPkg,
        tangutFont: body.tangutFont,
        cjkFont: body.cjkFont,
        mainFont: body.mainFont,
      });
      const styleSuffix =
        layoutStyle === 'leipzig'
          ? '_leipzig'
          : layoutStyle === 'horizontal'
            ? '_horiz'
            : layoutStyle === 'table'
              ? '_tbl'
              : '';
      const filename =
        scope === 'book'
          ? `${safeBookId}_full${styleSuffix}.tex`
          : `${safeBookId}_folio${body.folioNumber || 1}${styleSuffix}.tex`;
      res.json({ ok: true, filename, tex, stats, xelatexAvailable });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '匯出 XeLaTeX (.tex) 失敗。',
      });
    }
  });

  router.post('/api/collation/manuscripts/:bookId/export-txt', (req, res) => {
    try {
      const detail = getCollationManuscriptDetail(req.params.bookId);
      if (!detail) {
        res.status(404).json({ error: `找不到寫本：${req.params.bookId}` });
        return;
      }
      const body = (req.body || {}) as {
        scope?: 'folio' | 'book';
        folioNumber?: number;
        halfFilter?: 'both' | 'right' | 'left';
        showExampleHeader?: boolean;
        includeTranslation?: boolean;
        includeFolioHeaders?: boolean;
        columnGap?: number;
      };
      const scope = body.scope === 'book' ? 'book' : 'folio';
      const safeBookId = detail.book.id.replace(/[^a-zA-Z0-9._-]/g, '_');

      const glossEntries = listGlossCorpus({
        lang: 'tangut',
        source: detail.book.sourceDoc,
        limit: 5000,
      }).entries.map((e) => ({
        key: e.key,
        glossMarkdown: e.markdown,
        location: e.key,
      }));

      const { txt, stats } = buildManuscriptCollationTxtWithMeta({
        book: detail.book,
        scope,
        folioNumber: typeof body.folioNumber === 'number' ? body.folioNumber : undefined,
        halfFilter: body.halfFilter === 'right' || body.halfFilter === 'left' ? body.halfFilter : 'both',
        showExampleHeader: body.showExampleHeader !== false,
        includeTranslation: body.includeTranslation !== false,
        includeFolioHeaders: body.includeFolioHeaders !== false,
        columnGap: typeof body.columnGap === 'number' ? body.columnGap : 2,
        glossEntries,
      });

      const filename =
        scope === 'book'
          ? `${safeBookId}_full_leipzig.txt`
          : `${safeBookId}_folio${body.folioNumber || 1}_leipzig.txt`;
      res.json({ ok: true, filename, txt, stats });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '匯出純文字對齊檔 (.txt) 失敗。',
      });
    }
  });

  router.post('/api/collation/manuscripts/:bookId/compile-tex-pdf', async (req, res) => {
    try {
      const body = (req.body || {}) as { tex?: string; filename?: string };
      const tex = typeof body.tex === 'string' ? body.tex : '';
      if (!tex.trim()) {
        res.status(400).json({ error: '缺少可編譯的 XeLaTeX 原始碼。' });
        return;
      }
      if (tex.length > 4_000_000) {
        res.status(413).json({ error: 'XeLaTeX 原始碼過大，請改下載 .tex 後於本機編譯。' });
        return;
      }
      const { pdfBuffer, pdfFilename, compileMs } = await compileTexSourceToPdf(
        tex,
        body.filename || req.params.bookId,
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${pdfFilename}"`);
      res.setHeader('X-Compile-Ms', String(compileMs));
      res.send(pdfBuffer);
    } catch (err) {
      const e = err as Error & { code?: string; logTail?: string };
      const status = e.code === 'XELATEX_NOT_FOUND' ? 501 : 422;
      res.status(status).json({
        error: e.message || '本機 XeLaTeX 編譯 PDF 失敗。',
        xelatexMissing: e.code === 'XELATEX_NOT_FOUND',
        logTail: e.logTail || '',
      });
    }
  });

  router.get('/api/corpus/concordance', (req, res) => {
    try {
      const lang = typeof req.query.lang === 'string' ? req.query.lang : 'tangut';
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const minCount = Number(req.query.minCount) || 1;
      const divergentOnly = req.query.divergentOnly === '1' || req.query.divergentOnly === 'true';
      const limit = Number(req.query.limit) || 30;
      const offset = Number(req.query.offset) || 0;
      const data = listMorphemeConcordance({ lang, query, minCount, divergentOnly, limit, offset });
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法建立語素考釋索引。' });
    }
  });

  router.get('/api/corpus/review-queue', (req, res) => {
    try {
      const rawScope = typeof req.query.scope === 'string' ? req.query.scope : 'imported';
      const scope: 'imported' | 'draft' | 'all' =
        rawScope === 'draft' || rawScope === 'all' ? rawScope : 'imported';
      const rawFocus = typeof req.query.focus === 'string' ? req.query.focus : 'all';
      const focus: 'all' | 'ambiguous_particles' | 'non_yueji_tags' | 'glued_affixes' | 'uncertain' =
        rawFocus === 'ambiguous_particles' ||
        rawFocus === 'non_yueji_tags' ||
        rawFocus === 'glued_affixes' ||
        rawFocus === 'uncertain'
          ? rawFocus
          : 'all';
      const source = typeof req.query.source === 'string' ? req.query.source : 'all';
      const limit = Number(req.query.limit) || 25;
      const data = listActiveReviewQueue({ scope, focus, source, limit });
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法建立主動學習審校佇列。' });
    }
  });
  return router;
}
