import { Router } from 'express';
import { type RouteContext, initSse, sendSse } from './context.js';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { validateAccountEmail } from '../security.js';
import { optionalEnum, optionalNumber, optionalString, respondValidationError } from '../validation.js';
import { applyGeminiWebPasteToTask, createZeroTokenTask, deleteBridgeTask, dispatchTaskToAntigravity, getBridgeCapabilities, listBridgeTasks } from '../bridgeService.js';
import { checkVoxFiguraStatus, synthesizeWithVoxFigura } from '../voxfiguraBridgeService.js';
import { autoRunBridgeTask, getGeminiAccountStatus, launchGeminiAccountLogin } from '../geminiAccountService.js';
import { checkAndUpdateFlagrainModel, getFlagrainStatus, readCursiveAtlas, runLocalFlagrainGlyphOcr, type FlagrainCursiveMode } from '../flagrainOcrService.js';
import { compareUdTreebanks, computeTreebankStats, deleteCustomUdTreebank, exportUdTreebankConllu, getCrossLinguisticUdMatrix, getUdSentence, listUdTreebanks, searchUdTreebank, uploadCustomUdTreebank } from '../udSyntaxService.js';
import { getInboxDir, getSettings, saveSettings } from '../storage.js';
import { notifyDataChanged, scheduleQuietCloudPush } from '../syncService.js';
import { extractWordToAcademicMarkdown } from '../wordParser.js';
import { convertTangutFile, convertTangutText, getTangutConverterMeta, type FontOverrideScheme, type TangutFontScheme } from '../tangutConverterService.js';
export function createBridgeAndToolsRouter(ctx: RouteContext): Router {
  const router = Router();
  // --- Direct Google / Gemini Account OAuth CLI & @Gemini Auto-Runner ---
  router.get('/api/gemini-account/status', (_req, res) => {
    try {
      res.json({ status: getGeminiAccountStatus() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法偵測 Gemini 帳號狀態。' });
    }
  });

  router.post('/api/gemini-account/config', ctx.requireLocalHostAdmin, (req, res) => {
    try {
      const patch: Record<string, unknown> = {};
      if (typeof req.body?.geminiAccountEmail === 'string') {
        patch.geminiAccountEmail = validateAccountEmail(req.body.geminiAccountEmail);
      }
      if (typeof req.body?.preferGeminiAccountCli === 'boolean') {
        patch.preferGeminiAccountCli = req.body.preferGeminiAccountCli;
      }
      saveSettings(patch);
      res.json({ status: getGeminiAccountStatus() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '儲存帳號設定失敗。' });
    }
  });

  router.post('/api/gemini-account/login', ctx.requireLocalHostAdmin, (req, res) => {
    try {
      const email =
        typeof req.body?.email === 'string' ? validateAccountEmail(req.body.email) : undefined;
      const provider = req.body?.provider === 'gemini-cli' ? 'gemini-cli' : 'agy-cli';
      const result = launchGeminiAccountLogin({ email, provider });
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '啟動 Google 帳號登入流程失敗。' });
    }
  });

  // --- Zero-Token Bridge & @Gemini Auto-Execution Routes ---
  router.get('/api/bridge/status', (_req, res) => {
    try {
      res.json({
        capabilities: getBridgeCapabilities(),
        geminiAccount: getGeminiAccountStatus(),
        tasks: listBridgeTasks(),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 @Gemini 任務狀態。' });
    }
  });

  router.post('/api/bridge/tasks', ctx.upload.single('file'), async (req, res) => {
    try {
      const docId =
        typeof req.body?.docId === 'string' && req.body.docId.trim()
          ? req.body.docId.trim()
          : undefined;
      const action = (req.body?.action || 'full_translate') as
        | 'full_translate'
        | 'leipzig_gloss'
        | 'update_hmst'
        | 'custom_process'
        | 'literature_review'
        | 'style_extract';
      const instruction =
        String(req.body?.instruction || '').trim() ||
        '外語文獻逐段翻譯成中文；凡原文已是中文（無論簡體或繁體）皆原樣保留中文不作簡繁轉換。完整保留梵文 IAST、藏文威利/Unicode、西夏文與腳註，標明每段原始頁碼，並優先遵循現行 HMST 規範。';
      const startPage = req.body?.startPage ? Number(req.body.startPage) : undefined;
      const endPage = req.body?.endPage ? Number(req.body.endPage) : undefined;
      const pagesPerBatch = req.body?.pagesPerBatch ? Number(req.body.pagesPerBatch) : 5;

      let uploadedPdfPath: string | undefined;
      let rawText = typeof req.body?.rawText === 'string' ? req.body.rawText : undefined;
      let title = typeof req.body?.title === 'string' ? req.body.title.trim() : undefined;

      if (req.file) {
        const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
        if (!title) title = originalName.replace(/\.[^.]+$/, '');
        const lower = originalName.toLowerCase();
        if (lower.endsWith('.pdf')) {
          const tmpDir = path.join(getInboxDir(), '_bridge_uploads');
          fs.mkdirSync(tmpDir, { recursive: true });
          uploadedPdfPath = path.join(
            tmpDir,
            `${Date.now()}_${originalName.replace(/[^a-zA-Z0-9._\u4e00-\u9fff-]/g, '_')}`,
          );
          fs.writeFileSync(uploadedPdfPath, req.file.buffer);
        } else if (lower.endsWith('.docx') || lower.endsWith('.doc')) {
          const parsed = await extractWordToAcademicMarkdown(req.file.buffer, originalName);
          rawText = parsed.markdown;
        } else {
          rawText = req.file.buffer.toString('utf-8');
        }
      }

      const task = await createZeroTokenTask({
        docId,
        title,
        action,
        instruction,
        rawText,
        uploadedPdfPath,
        startPage,
        endPage,
        pagesPerBatch,
      });
      notifyDataChanged('all');
      res.json({ task });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '建立零 Token 任務失敗。' });
    }
  });

  router.post('/api/bridge/tasks/:id/auto-run', async (req, res) => {
    const controller = new AbortController();
    // IMPORTANT: Listen on `res.on('close')`, NOT `req.on('close')`!
    // In Node.js 18+, `req.on('close')` fires immediately once express.json() finishes reading the POST body.
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    initSse(res);
    try {
      const preferredEngine =
        req.body?.preferredEngine === 'gemini-cli' ||
        req.body?.preferredEngine === 'agy-cli' ||
        req.body?.preferredEngine === 'gemini-api'
          ? req.body.preferredEngine
          : 'gemini-api';
      const allowApiFallback = req.body?.allowApiFallback !== false;
      const geminiCliModel =
        typeof req.body?.geminiCliModel === 'string' ? req.body.geminiCliModel.trim() : undefined;
      const apiModel =
        typeof req.body?.apiModel === 'string' && req.body.apiModel.trim()
          ? req.body.apiModel.trim()
          : geminiCliModel;
      const rawThinking = String(req.body?.thinkingMode || 'auto').toLowerCase();
      const thinkingMode: 'auto' | 'low' | 'medium' | 'high' =
        rawThinking === 'low' || rawThinking === 'medium' || rawThinking === 'high'
          ? rawThinking
          : 'auto';
      const mode = req.body?.mode === 'replace' ? 'replace' : 'append';

      const result = await autoRunBridgeTask({
        taskId: req.params.id,
        preferredEngine,
        allowApiFallback,
        geminiCliModel,
        apiModel,
        thinkingMode,
        mode,
        signal: controller.signal,
        callbacks: {
          onStatus: (message, progress) => sendSse(res, 'status', { message, progress }),
          onDelta: (text) => sendSse(res, 'delta', { text }),
          onBatchDone: (info) => {
            notifyDataChanged('documents', info.docId);
            scheduleQuietCloudPush();
            sendSse(res, 'batch_done', info);
          },
        },
      });

      if (result.doc) {
        notifyDataChanged('documents', result.doc.id);
      } else {
        notifyDataChanged('all');
      }
      scheduleQuietCloudPush();
      sendSse(res, 'done', {
        task: result.task,
        docId: result.doc?.id,
        reviewId: result.review?.id,
        engineUsed: result.engineUsed,
        modelUsed: result.modelUsed,
        processedCount: result.processedCount,
      });
    } catch (err) {
      sendSse(res, 'error', {
        error: err instanceof Error ? err.message : '@Gemini 自動執行失敗。',
      });
    } finally {
      res.end();
    }
  });

  router.post('/api/bridge/tasks/:id/dispatch-antigravity', async (req, res) => {
    try {
      const result = await dispatchTaskToAntigravity(req.params.id);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '派發至 Antigravity 失敗。' });
    }
  });

  router.post('/api/bridge/tasks/:id/apply-paste', (req, res) => {
    try {
      const pastedContent = String(req.body?.pastedContent || '');
      const mode = req.body?.mode === 'replace' ? 'replace' : 'append';
      const batchIndex = typeof req.body?.batchIndex === 'number' ? req.body.batchIndex : undefined;
      const result = applyGeminiWebPasteToTask({
        taskId: req.params.id,
        batchIndex,
        pastedContent,
        mode,
      });
      notifyDataChanged('documents', result.doc.id);
      scheduleQuietCloudPush();
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '貼回解析失敗。' });
    }
  });

  router.delete('/api/bridge/tasks/:id', (req, res) => {
    const ok = deleteBridgeTask(req.params.id);
    if (!ok) {
      res.status(404).json({ error: '找不到任務。' });
      return;
    }
    res.json({ ok: true });
  });

  // --- Built-in Tangut Font Converter (Tangut Converter V1.5 Engine) ---
  const VALID_SOURCE_SCHEMES = new Set<TangutFontScheme>([
    'auto',
    'unicode',
    'jys',
    'tw_tangut',
    'tw_xmxh',
    'lid',
  ]);
  const VALID_TARGET_SCHEMES = new Set<Exclude<TangutFontScheme, 'auto'>>([
    'unicode',
    'jys',
    'tw_tangut',
    'tw_xmxh',
    'lid',
  ]);

  router.get('/api/tangut-converter/meta', (_req, res) => {
    try {
      res.json(getTangutConverterMeta());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏字體對照表。' });
    }
  });

  // --- FlagRain Tangut MixOCR Local Engine & Auto-Updater ---
  router.get('/api/flagrain/status', async (_req, res) => {
    try {
      const status = await getFlagrainStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 FlagRain OCR 模型狀態。' });
    }
  });

  router.post('/api/flagrain/update', async (req, res) => {
    try {
      const force = req.body?.force !== false;
      const result = await checkAndUpdateFlagrainModel({ autoApply: true, force });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '檢查或更新 FlagRain OCR 模型失敗。' });
    }
  });

  router.get('/api/flagrain/cursive-atlas', (_req, res) => {
    const atlas = readCursiveAtlas();
    if (!atlas) {
      res.status(404).json({ error: '尚未安裝本機 BabelStone 西夏草書 OCR 擴展字譜。' });
      return;
    }
    res.json(atlas);
  });

  router.post('/api/flagrain/glyph', ctx.upload.single('file'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: '請上傳裁切好的西夏單字圖片（支援草書寫本字形）。' });
      return;
    }
    const rawCursive = String(req.body?.cursiveMode || 'auto').toLowerCase();
    const cursiveMode: FlagrainCursiveMode =
      rawCursive === 'cursive' || rawCursive === 'off' ? rawCursive : 'auto';
    const topK = Math.max(1, Math.min(48, Number(req.body?.topK) || 24));
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-glyph-'));
    const safeName = path.basename(req.file.originalname || 'glyph.png').replace(/[^\w.\-\u4e00-\u9fff]/g, '_') || 'glyph.png';
    const inputPath = path.join(tmpDir, safeName);
    fs.writeFileSync(inputPath, req.file.buffer);
    try {
      const result = await runLocalFlagrainGlyphOcr({ inputPath, cursiveMode, topK });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '本機西夏單字／草書 OCR 辨識失敗。',
      });
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // ignore
      }
    }
  });

  // --- Local Fine-Tuned Tangut NLP Auto-Glosser Health Proxy ---
  router.get('/api/tangut-glosser/health', async (req, res) => {
    const settings = getSettings();
    const rawUrl =
      (typeof req.query.url === 'string' && req.query.url.trim()) ||
      settings.localTangutGlosserUrl ||
      'http://127.0.0.1:8765';
    const baseUrl = rawUrl.replace(/\/+$/, '');
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      const resp = await fetch(`${baseUrl}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!resp.ok) {
        res.json({ ok: false, url: baseUrl, error: `HTTP ${resp.status}` });
        return;
      }
      const data = (await resp.json()) as {
        ok?: boolean;
        engine?: string;
        model?: string;
        version?: string;
        standard?: string;
      };
      res.json({
        ok: Boolean(data.ok),
        url: baseUrl,
        engine: data.engine || 'tangut-glosser',
        model: data.model || '',
        version: data.version || '',
        standard: data.standard || '',
      });
    } catch (err) {
      res.json({
        ok: false,
        url: baseUrl,
        error: err instanceof Error ? err.message : '無法連線至本地 Tangut Glosser 服務',
      });
    }
  });

  router.post('/api/tangut-converter/text', (req, res) => {
    try {
      const text = String(req.body?.text ?? '');
      const rawSource = String(req.body?.sourceFont || 'auto') as TangutFontScheme;
      const rawTarget = String(req.body?.targetFont || 'unicode') as Exclude<TangutFontScheme, 'auto'>;
      const sourceFont: TangutFontScheme = VALID_SOURCE_SCHEMES.has(rawSource) ? rawSource : 'auto';
      const targetFont: Exclude<TangutFontScheme, 'auto'> = VALID_TARGET_SCHEMES.has(rawTarget)
        ? rawTarget
        : 'unicode';
      const result = convertTangutText(text, sourceFont, targetFont);
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '西夏字體文字轉換失敗。' });
    }
  });

  router.post('/api/tangut-converter/file', ctx.upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: '請選擇或拖拽要轉換的 Word (.docx / .doc)、PDF 或文字檔案。' });
        return;
      }
      const rawSource = String(req.body?.sourceFont || 'auto') as TangutFontScheme;
      const rawTarget = String(req.body?.targetFont || 'unicode') as Exclude<TangutFontScheme, 'auto'>;
      const sourceFont: TangutFontScheme = VALID_SOURCE_SCHEMES.has(rawSource) ? rawSource : 'auto';
      const targetFont: Exclude<TangutFontScheme, 'auto'> = VALID_TARGET_SCHEMES.has(rawTarget)
        ? rawTarget
        : 'unicode';

      // Optional per-font scheme overrides (JSON object mapping font name -> scheme | 'ignore')
      let fontOverrides: Record<string, FontOverrideScheme> | undefined;
      const rawOverrides = typeof req.body?.fontOverrides === 'string' ? req.body.fontOverrides.trim() : '';
      if (rawOverrides) {
        try {
          const parsed = JSON.parse(rawOverrides) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const clean: Record<string, FontOverrideScheme> = {};
            for (const [k, v] of Object.entries(parsed)) {
              const val = String(v || '');
              if (val === 'ignore' || VALID_TARGET_SCHEMES.has(val as Exclude<TangutFontScheme, 'auto'>)) {
                clean[k] = val as FontOverrideScheme;
              }
            }
            if (Object.keys(clean).length > 0) {
              fontOverrides = clean;
            }
          }
        } catch {
          // ignore malformed fontOverrides JSON
        }
      }

      const outputWordFont =
        typeof req.body?.outputWordFont === 'string' && req.body.outputWordFont.trim()
          ? req.body.outputWordFont.trim().slice(0, 80)
          : undefined;

      // Multer decodes originalname as latin1 on some platforms; decode UTF-8 safely
      let originalName = file.originalname || 'document.txt';
      try {
        const decoded = Buffer.from(originalName, 'latin1').toString('utf8');
        if (!decoded.includes('\ufffd') && /[\u4e00-\u9fff]/.test(decoded)) {
          originalName = decoded;
        }
      } catch {
        // keep originalName
      }
      const result = await convertTangutFile(file.buffer, originalName, sourceFont, targetFont, {
        fontOverrides,
        outputWordFont,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '西夏字體檔案轉換失敗。' });
    }
  });

  // =============================================================================
  // Universal Dependencies Syntax Search, Statistics, Tree Visualization & Cross-Linguistic Comparison
  // =============================================================================
  router.get('/api/ud/treebanks', (_req, res) => {
    try {
      res.json({ treebanks: listUdTreebanks() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 UD 樹庫列表。' });
    }
  });

  router.post('/api/ud/search', (req, res) => {
    try {
      const treebankId = optionalString(req.body, 'treebankId', { maxLength: 64 }) || 'txg_mica';
      const grewQuery = optionalString(req.body, 'grewQuery', { maxLength: 2000 });
      const headUpos = optionalString(req.body, 'headUpos', { maxLength: 32 });
      const depUpos = optionalString(req.body, 'depUpos', { maxLength: 32 });
      const deprel = optionalString(req.body, 'deprel', { maxLength: 64 });
      const order = optionalEnum(req.body, 'order', ['dep_before_head', 'head_before_dep', 'any']) || 'any';
      const keyword = optionalString(req.body, 'keyword', { maxLength: 200 });
      const limit = optionalNumber(req.body, 'limit', { min: 1, max: 2000 });
      const result = searchUdTreebank({
        treebankId,
        grewQuery,
        headUpos,
        depUpos,
        deprel,
        order,
        keyword,
        limit: limit ? Number(limit) : 60,
      });
      res.json(result);
    } catch (err) {
      if (respondValidationError(res, err)) return;
      res.status(400).json({ error: err instanceof Error ? err.message : 'UD 句法檢索失敗。' });
    }
  });

  router.get('/api/ud/stats/:treebankId', (req, res) => {
    try {
      const stats = computeTreebankStats(req.params.treebankId);
      res.json({ stats });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : '找不到此樹庫統計。' });
    }
  });

  router.get('/api/ud/compare', (req, res) => {
    try {
      const a = String(req.query.a || 'txg_lotus');
      const b = String(req.query.b || 'txg_avatamsaka');
      res.json(compareUdTreebanks(a, b));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '雙語料庫對比統計失敗。' });
    }
  });

  router.get('/api/ud/cross-linguistic', (_req, res) => {
    try {
      res.json(getCrossLinguisticUdMatrix());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '跨語言 UD 類型學計算失敗。' });
    }
  });

  router.get('/api/ud/sentence/:treebankId/:sentId', (req, res) => {
    try {
      const sentence = getUdSentence(req.params.treebankId, req.params.sentId);
      if (!sentence) {
        res.status(404).json({ error: '找不到指定句法樹。' });
        return;
      }
      res.json({ sentence });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '讀取句法樹失敗。' });
    }
  });

  router.get('/api/ud/export/:treebankId', (req, res) => {
    try {
      const exported = exportUdTreebankConllu(req.params.treebankId);
      if (!exported) {
        res.status(404).json({ error: '找不到指定的樹庫。' });
        return;
      }
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${exported.filename}"`);
      res.send(exported.content);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '匯出 CoNLL-U 失敗。' });
    }
  });

  router.post('/api/ud/treebanks/upload', ctx.upload.single('file'), (req, res) => {
    try {
      const conlluContent = req.file
        ? req.file.buffer.toString('utf-8')
        : String(req.body?.conlluContent || '');
      const name = String(req.body?.name || req.file?.originalname?.replace(/\.conllu$/i, '') || '').trim();
      if (!name) {
        res.status(400).json({ error: '請輸入自訂樹庫名稱。' });
        return;
      }
      const meta = uploadCustomUdTreebank({
        name,
        shortName: typeof req.body?.shortName === 'string' ? req.body.shortName : undefined,
        language: String(req.body?.language || 'Tibetan / Sino-Tibetan'),
        languageCode: typeof req.body?.languageCode === 'string' ? req.body.languageCode : 'und',
        family: typeof req.body?.family === 'string' ? req.body.family : 'Sino-Tibetan / Custom',
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        conlluContent,
      });
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ treebank: meta, treebanks: listUdTreebanks() });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '上傳 CoNLL-U 樹庫失敗。' });
    }
  });

  router.delete('/api/ud/treebanks/:id', (req, res) => {
    try {
      const deleted = deleteCustomUdTreebank(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: '找不到可刪除的自訂樹庫（內建樹庫不可刪除）。' });
        return;
      }
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ ok: true, treebanks: listUdTreebanks() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '刪除樹庫失敗。' });
    }
  });

  // --- Tangut Speech: Optional Local VoxFigura Neural Engine Bridge ---
  router.get('/api/tangut-voice/voxfigura/status', async (req, res) => {
    try {
      const url = typeof req.query.url === 'string' && req.query.url.trim() ? req.query.url.trim() : undefined;
      const status = await checkVoxFiguraStatus(url);
      res.json(status);
    } catch (err) {
      res.status(400).json({
        reachable: false,
        enabled: false,
        url: String(req.query.url || ''),
        synthMode: 'neural',
        neuralReady: false,
        physicalReady: false,
        latencyMs: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  router.post('/api/tangut-voice/voxfigura/test', async (req, res) => {
    try {
      const url = typeof req.body?.url === 'string' && req.body.url.trim() ? req.body.url.trim() : undefined;
      const token = typeof req.body?.token === 'string' ? req.body.token : undefined;
      const status = await checkVoxFiguraStatus(url, token);
      res.json(status);
    } catch (err) {
      res.status(400).json({
        reachable: false,
        enabled: false,
        url: String(req.body?.url || ''),
        synthMode: 'neural',
        neuralReady: false,
        physicalReady: false,
        latencyMs: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  router.post('/api/tangut-voice/voxfigura/synthesize', async (req, res) => {
    try {
      const body = req.body || {};
      const result = await synthesizeWithVoxFigura({
        feet: body.feet,
        voice: body.voice === 'female' ? 'female' : 'male',
        rate: Number(body.rate) || 0.92,
        synthMode: body.synthMode === 'physical' ? 'physical' : (body.synthMode === 'neural' ? 'neural' : undefined),
      });
      res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'VoxFigura 本機合成失敗。';
      res.status(502).json({ ok: false, error: message });
    }
  });
  return router;
}
