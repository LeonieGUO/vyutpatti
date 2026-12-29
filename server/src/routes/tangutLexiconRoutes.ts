import { Router } from 'express';
import { type RouteContext } from './context.js';
import { optionalEnum, optionalString, requireString, respondValidationError } from '../validation.js';
import {
  loadBuddhistPrivateOverlay,
  rebuildBuddhistPrivateOverlay,
  updateBuddhistOverlayEntry,
  type BuddhistVerificationStatus,
} from '../buddhistProvenanceService.js';
import {
  loadVerbPrivateOverlay,
  rebuildVerbPrivateOverlay,
  updateVerbOverlayEntry,
  type VerbVerificationStatus,
} from '../verbProvenanceService.js';
import { isLoopbackRemoteAddress } from '../security.js';
import { addCorpusInterpretation, clearRuntimeGlossCache, deleteCorpusInterpretation, deleteGlossCorpusEntry, getGrammarKb, mergeGrammarRules, saveGlossBlocksToCorpus, saveGrammarKb, updateGlossCorpusEntry, type CorpusVerificationStatus, type GrammarLanguage, type InterpretationStance } from '../grammarKbService.js';
import { getTangutCatalogMeta, searchTangutCatalog } from '../tangutCatalogService.js';
import { ensureTangutDictionariesBootstrapped, getHanXiaomangPagePng, getLiFanwenPagePng, getTangutDictBootstrapStatus, getTangutDictMeta, importLocalDictionaryScanPack, lookupTangutLexicon, searchTangutDictEntries, searchTangutDictExamples, stepHanXiaomangPage } from '../tangutDictService.js';
import { findSimilarTangutGlyphs, getTangutCangjieRoots, listTangutRadicals, queryTangutIme, searchTangutByChineseMeaning, searchTangutByRadicals, type TangutImeMode } from '../tangutImeService.js';
import { getSettings } from '../storage.js';
import { notifyDataChanged, scheduleQuietCloudPush } from '../syncService.js';
export function createTangutLexiconRouter(ctx: RouteContext): Router {
  const router = Router();
  // --- Unified Tangut Lexicon & Grammar Phenomenon Lookup ---
  router.get('/api/tangut-lexicon/lookup', (req, res) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const fuzzy = req.query.fuzzy !== '0' && req.query.fuzzy !== 'false';
      const limit = Number(req.query.limit) || 16;
      res.json(lookupTangutLexicon({ query, fuzzy, limit }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '西夏語辭書查詢失敗。' });
    }
  });

  // --- Tangut Online IME (Cangjie / Four-Corner / XHZD Serial / Phonetic / Chinese & English) ---
  router.get('/api/tangut-ime/cangjie-roots', (_req, res) => {
    try {
      res.json(getTangutCangjieRoots());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏倉頡字根表。' });
    }
  });

  router.get('/api/tangut-ime/query', (req, res) => {
    try {
      const rawMode = typeof req.query.mode === 'string' ? req.query.mode : 'auto';
      const mode: TangutImeMode =
        rawMode === 'cangjie' ||
        rawMode === 'four_corner' ||
        rawMode === 'xhzd_no' ||
        rawMode === 'phonetic' ||
        rawMode === 'chinese'
          ? rawMode
          : 'auto';
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 5;
      res.json(queryTangutIme({ mode, q, page, pageSize }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '西夏文在線輸入法檢索失敗。' });
    }
  });

  // --- Tangut Radical / Component Lookup ---
  router.get('/api/tangut-lexicon/radicals', (req, res) => {
    try {
      const position = typeof req.query.position === 'string' ? req.query.position : 'all';
      const limit = Number(req.query.limit) || 120;
      res.json(listTangutRadicals({ position, limit }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏文部首部件表。' });
    }
  });

  router.get('/api/tangut-lexicon/by-radical', (req, res) => {
    try {
      const rawComps = typeof req.query.components === 'string' ? req.query.components : '';
      const components = rawComps
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const position = typeof req.query.position === 'string' ? req.query.position : 'all';
      const strokes = Number(req.query.strokes) || 0;
      const limit = Number(req.query.limit) || 80;
      res.json(searchTangutByRadicals({ components, position, strokes, limit }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '部首檢索西夏字失敗。' });
    }
  });

  // --- Tangut Visually Similar / Confusable Glyph Lookup ---
  router.get('/api/tangut-lexicon/similar', (req, res) => {
    try {
      const char = typeof req.query.char === 'string' ? req.query.char : '';
      const limit = Number(req.query.limit) || 24;
      res.json(findSimilarTangutGlyphs({ char, limit }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '形近字檢索失敗。' });
    }
  });

  // --- Chinese Semantic -> Tangut Character Jump ---
  router.get('/api/tangut-lexicon/by-chinese', (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const limit = Number(req.query.limit) || 36;
      res.json(searchTangutByChineseMeaning({ q, limit }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '漢字近義西夏字檢索失敗。' });
    }
  });

  // --- Automatic Tangut Dictionary Data Pack Bootstrap Status & Trigger ---
  router.get('/api/tangut-lexicon/bootstrap-status', (_req, res) => {
    res.json(getTangutDictBootstrapStatus());
  });

  router.post('/api/tangut-lexicon/bootstrap', (req, res) => {
    const textOnly = Boolean(req.body?.textOnly);
    void ensureTangutDictionariesBootstrapped({ textOnly, force: true });
    res.json(getTangutDictBootstrapStatus());
  });

  // --- User-Supplied Local Dictionary Scan Pack Import (Copyright-Safe Local Only) ---
  router.post(
    '/api/tangut-lexicon/import-scan-db',
    ctx.requireLocalHostAdmin,
    ctx.upload.single('file'),
    (req, res) => {
      try {
        const rawDict = String(req.body?.dict || req.query?.dict || '').trim().toLowerCase();
        if (rawDict !== 'han' && rawDict !== 'li') {
          res.status(400).json({ error: 'dict 參數必須為 "han" 或 "li"。' });
          return;
        }
        const sourcePath = typeof req.body?.sourcePath === 'string' ? req.body.sourcePath.trim() : '';
        const buffer = req.file?.buffer;
        const result = importLocalDictionaryScanPack({
          dict: rawDict,
          sourcePath: sourcePath || undefined,
          buffer,
        });
        res.json({ ok: true, ...result });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : '本機辭書掃描圖庫匯入失敗。',
        });
      }
    },
  );

  // --- Zhang Enfu (2024) Extant Tangut & Khara-Khoto Manuscript Catalog ---
  router.get('/api/tangut-catalog/meta', (_req, res) => {
    try {
      res.json(getTangutCatalogMeta());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取黑水城文獻總目録資訊。' });
    }
  });

  router.get('/api/tangut-catalog/search', (req, res) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const collection = typeof req.query.collection === 'string' ? req.query.collection : 'all';
      const source = typeof req.query.source === 'string' ? req.query.source : 'all';
      const limit = Number(req.query.limit) || 40;
      const offset = Number(req.query.offset) || 0;
      res.json(searchTangutCatalog({ query, collection, source, limit, offset }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '檢索存世西夏文獻目錄失敗。' });
    }
  });

  // --- Local Private Tangut Dictionaries (Han Xiaomang & Li Fanwen) ---
  router.get('/api/tangut-dict/meta', (_req, res) => {
    try {
      res.json(getTangutDictMeta());
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取西夏詞典資訊。' });
    }
  });

  router.get('/api/tangut-dict/examples', (req, res) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const book = typeof req.query.book === 'string' ? req.query.book : 'all';
      const rawDict = typeof req.query.dictSource === 'string' ? req.query.dictSource : 'all';
      const dictSource = rawDict === 'han' || rawDict === 'li' ? rawDict : 'all';
      const limit = Number(req.query.limit) || 30;
      const offset = Number(req.query.offset) || 0;
      res.json(searchTangutDictExamples({ query, book, dictSource, limit, offset }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '檢索詞典例句失敗。' });
    }
  });

  router.get('/api/tangut-dict/entries', (req, res) => {
    try {
      const query = typeof req.query.q === 'string' ? req.query.q : '';
      const rawType = typeof req.query.type === 'string' ? req.query.type : 'all';
      const entryType = rawType === 'head' || rawType === 'word' ? rawType : 'all';
      const limit = Number(req.query.limit) || 24;
      const offset = Number(req.query.offset) || 0;
      res.json(searchTangutDictEntries({ query, entryType, limit, offset }));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '檢索詞典字頭失敗。' });
    }
  });

  router.get('/api/tangut-dict/li-page/:pageId', (req, res) => {
    try {
      const pageId = String(req.params.pageId || '');
      const png = getLiFanwenPagePng(pageId);
      if (!png) {
        res.status(404).json({ error: '本機未找到對應之李範文《簡明夏漢字典》掃描頁。' });
        return;
      }
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.send(png);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '讀取詞典掃描頁失敗。' });
    }
  });

  router.get('/api/tangut-dict/han-page/:pageId', (req, res) => {
    try {
      const pageId = String(req.params.pageId || '');
      const png = getHanXiaomangPagePng(pageId);
      if (!png) {
        res.status(404).json({ error: '本機未找到對應之韓小忙《西夏文詞典》掃描頁。' });
        return;
      }
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.send(png);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '讀取韓小忙詞典掃描頁失敗。' });
    }
  });

  router.get('/api/tangut-dict/han-page-step/:pageId', (req, res) => {
    try {
      const pageId = String(req.params.pageId || '');
      const delta = Number(req.query.delta || 1);
      const nextPageId = stepHanXiaomangPage(pageId, delta);
      res.json({ pageId: nextPageId });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '翻頁查詢失敗。' });
    }
  });

  router.post('/api/tangut-dict/batch-gloss-drafts', async (req, res) => {
    try {
      const book = typeof req.body?.book === 'string' ? req.body.book : 'all';
      const query = typeof req.body?.q === 'string' ? req.body.q : '';
      const limit = Math.min(50, Math.max(1, Number(req.body?.limit) || 15));
      const settings = getSettings();
      const baseUrl = (settings.localTangutGlosserUrl || 'http://127.0.0.1:8765').replace(/\/+$/, '');

      // Verify local MLX engine is alive before starting batch
      const healthCtrl = new AbortController();
      const healthTimer = setTimeout(() => healthCtrl.abort(), 3000);
      const healthResp = await fetch(`${baseUrl}/health`, { signal: healthCtrl.signal }).catch(() => null);
      clearTimeout(healthTimer);
      if (!healthResp || !healthResp.ok) {
        res.status(503).json({
          error: `本地西夏語 MLX 模型（${baseUrl}）尚未啟動，請先於「設定 → 本地西夏語 NLP 模型」確認連線。`,
        });
        return;
      }

      const searchRes = searchTangutDictExamples({ query, book, limit: limit * 3, offset: 0 });
      const tangutCharRe = /[\u{17000}-\u{18AFF}\u{18D00}-\u{18D7F}]/gu;
      const folioClutterRe = /[（(]《[^》]{1,6}》\.?\s*\d+[a-z]?[；;、,\s\d《》.]*[）)]/g;

      let addedCount = 0;
      let skippedCount = 0;
      let failedCount = 0;

      for (const ex of searchRes.examples) {
        if (addedCount >= limit) break;
        const chars = ex.exTangut.match(tangutCharRe) || [];
        const cleanEx = chars.join('');
        if (chars.length < 3 || chars.length > 22) {
          skippedCount++;
          continue;
        }

        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 45000);
          const resp = await fetch(`${baseUrl}/gloss`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: cleanEx, contextTranslation: ex.exChinese }),
            signal: ctrl.signal,
          });
          clearTimeout(timer);
          if (!resp.ok) {
            failedCount++;
            continue;
          }
          const data = (await resp.json()) as { markdown?: string; engine?: string };
          const rawMd = String(data.markdown || '');
          if (!rawMd.includes('\\gla ')) {
            failedCount++;
            continue;
          }
          // Clean folio clutter & enforce authoritative Han Xiaomang Chinese translation as \ft
          const cleanedLines = rawMd.split(/\r?\n/).map((line) => {
            if (line.trim().startsWith('\\glc ')) {
              return line.replace(folioClutterRe, '');
            }
            if (line.trim().startsWith('\\ft ') && ex.exChinese) {
              return `\\ft ${ex.exChinese}`;
            }
            return line;
          });
          const finalMd = cleanedLines.join('\n');
          saveGlossBlocksToCorpus({
            markdown: finalMd,
            sourceDoc: '韓小忙《西夏文詞典》（AI 預標註）',
            lang: 'tangut',
            status: 'draft',
            engine: data.engine || 'mlx-lora:qwen25-3b-tangut-v2',
            reviewerNote: ex.citation
              ? `韓小忙《西夏文詞典》原典出處：${ex.citation}`
              : `韓小忙《西夏文詞典》・${ex.citationBook}`,
          });
          addedCount++;
        } catch {
          failedCount++;
        }
      }

      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ ok: true, addedCount, skippedCount, failedCount });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '批次預標註失敗。' });
    }
  });

  router.post('/api/corpus/:key/interpretations', (req, res) => {
    try {
      const key = String(req.params.key || '').trim();
      if (!key) {
        res.status(400).json({ error: '缺少語料鍵值。' });
        return;
      }
      const entry = addCorpusInterpretation(key, {
        scholar: String(req.body?.scholar || ''),
        citation: typeof req.body?.citation === 'string' ? req.body.citation : undefined,
        targetForm: typeof req.body?.targetForm === 'string' ? req.body.targetForm : undefined,
        reading: typeof req.body?.reading === 'string' ? req.body.reading : undefined,
        stance: typeof req.body?.stance === 'string' ? (req.body.stance as InterpretationStance) : undefined,
        commentary: String(req.body?.commentary || ''),
      });
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ ok: true, entry });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '新增學者考異失敗。' });
    }
  });

  router.delete('/api/corpus/:key/interpretations/:interpId', (req, res) => {
    try {
      const key = String(req.params.key || '').trim();
      const interpId = String(req.params.interpId || '').trim();
      if (!key || !interpId) {
        res.status(400).json({ error: '缺少條目鍵值。' });
        return;
      }
      const entry = deleteCorpusInterpretation(key, interpId);
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ ok: true, entry });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : '刪除考異失敗。' });
    }
  });

  router.post('/api/corpus/save', (req, res) => {
    try {
      const markdown = String(req.body?.markdown || '');
      const sourceDoc = typeof req.body?.sourceDoc === 'string' ? req.body.sourceDoc : undefined;
      const lang = typeof req.body?.lang === 'string' ? (req.body.lang as GrammarLanguage) : undefined;
      const rawStatus = typeof req.body?.status === 'string' ? req.body.status : undefined;
      const status: CorpusVerificationStatus | undefined =
        rawStatus === 'verified' || rawStatus === 'imported' || rawStatus === 'draft'
          ? rawStatus
          : undefined;
      const engine = typeof req.body?.engine === 'string' ? req.body.engine : undefined;
      const reviewerNote = typeof req.body?.reviewerNote === 'string' ? req.body.reviewerNote : undefined;
      const result = saveGlossBlocksToCorpus({ markdown, sourceDoc, lang, status, engine, reviewerNote });
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '寫入個人語料庫失敗。' });
    }
  });

  router.patch('/api/corpus/:key', (req, res) => {
    try {
      const key = String(req.params.key || '').trim();
      if (!key) {
        res.status(400).json({ error: '缺少語料鍵值。' });
        return;
      }
      const rawStatus = typeof req.body?.status === 'string' ? req.body.status : undefined;
      const status: CorpusVerificationStatus | undefined =
        rawStatus === 'verified' || rawStatus === 'imported' || rawStatus === 'draft'
          ? rawStatus
          : undefined;
      const sourceDoc = typeof req.body?.sourceDoc === 'string' ? req.body.sourceDoc : undefined;
      const reviewerNote = typeof req.body?.reviewerNote === 'string' ? req.body.reviewerNote : undefined;
      const markdown = typeof req.body?.markdown === 'string' ? req.body.markdown : undefined;

      const entry = updateGlossCorpusEntry(key, { status, sourceDoc, reviewerNote, markdown });
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ ok: true, entry });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : '更新語料條目失敗。' });
    }
  });

  router.delete('/api/corpus/:key', (req, res) => {
    try {
      const key = String(req.params.key || '').trim();
      if (!key) {
        res.status(400).json({ error: '缺少語料鍵值。' });
        return;
      }
      const result = deleteGlossCorpusEntry(key);
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json(result);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : '刪除語料條目失敗。' });
    }
  });

  router.post('/api/corpus/clear-runtime-cache', (_req, res) => {
    try {
      const result = clearRuntimeGlossCache();
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '清理 AI 暫存快取失敗。' });
    }
  });

  router.get('/api/grammar-kb', (_req, res) => {
    res.json({ grammarKb: getGrammarKb() });
  });

  router.post('/api/grammar-kb/merge', (req, res) => {
    try {
      const rawLang = String(req.body?.language || 'tangut').toLowerCase();
      const language: GrammarLanguage =
        rawLang === 'tibetan' || rawLang === 'sanskrit' ? rawLang : 'tangut';
      const sourceTitle = String(req.body?.sourceTitle || '').trim() || '未命名語法教材';
      const author = typeof req.body?.author === 'string' ? req.body.author.trim() : undefined;
      const rules = Array.isArray(req.body?.rules) ? req.body.rules : [];
      if (rules.length === 0) {
        res.status(400).json({ error: '請提供至少一條語法規則。' });
        return;
      }
      const updated = mergeGrammarRules({ language, sourceTitle, author, rules });
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ grammarKb: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '寫入語法知識庫失敗。' });
    }
  });

  router.put('/api/grammar-kb', (req, res) => {
    try {
      if (!req.body || !Array.isArray(req.body.rules)) {
        res.status(400).json({ error: '無效的語法知識庫格式。' });
        return;
      }
      const saved = saveGrammarKb(req.body);
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ grammarKb: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '儲存語法知識庫失敗。' });
    }
  });
  // --- Local-Only Private Buddhist Lexicon Provenance & Verification Overlay ---
  // Strictly isolated to local loopback desktop instances; NEVER exposed on Cloud Run or LAN peers.
  router.get('/api/tangut-lexicon/buddhist-overlay', (req, res) => {
    if (ctx.isCloudRun || !isLoopbackRemoteAddress(req.socket?.remoteAddress)) {
      res.json({ available: false, reason: 'local_only' });
      return;
    }
    try {
      const overlay = loadBuddhistPrivateOverlay();
      if (!overlay) {
        res.json({ available: false, reason: 'not_built' });
        return;
      }
      res.json({ available: true, overlay });
    } catch (err) {
      res.status(500).json({
        available: false,
        error: err instanceof Error ? err.message : '無法讀取本機私有考據層。',
      });
    }
  });

  router.post('/api/tangut-lexicon/buddhist-overlay/rebuild', ctx.requireLocalHostAdmin, (_req, res) => {
    try {
      const overlay = rebuildBuddhistPrivateOverlay();
      res.json({ available: true, overlay });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '重掃本機書庫考據失敗。',
      });
    }
  });

  router.put('/api/tangut-lexicon/buddhist-overlay/entry', ctx.requireLocalHostAdmin, (req, res) => {
    try {
      const headword = requireString(req.body, 'headword', {
        maxLength: 64,
        message: '缺少詞頭（headword）。',
      });
      const status = optionalEnum(req.body, 'status', [
        'verified',
        'scholarly',
        'draft',
      ]) as BuddhistVerificationStatus | undefined;
      const result = updateBuddhistOverlayEntry({
        headword,
        status,
        resetManualStatus: Boolean(req.body?.resetManualStatus),
        manualNote: optionalString(req.body, 'manualNote', { maxLength: 4000, trim: false }),
        manualRef: optionalString(req.body, 'manualRef', { maxLength: 500, trim: false }),
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      if (respondValidationError(res, err)) return;
      res.status(400).json({
        error: err instanceof Error ? err.message : '更新本機審定狀態失敗。',
      });
    }
  });

  // --- Local-Only Private Tangut Verbinator Provenance & Verification Overlay ---
  // Strictly isolated to local loopback desktop instances; NEVER exposed on Cloud Run or LAN peers.
  router.get('/api/tangut-lexicon/verb-overlay', (req, res) => {
    if (ctx.isCloudRun || !isLoopbackRemoteAddress(req.socket?.remoteAddress)) {
      res.json({ available: false, reason: 'local_only' });
      return;
    }
    try {
      const overlay = loadVerbPrivateOverlay();
      if (!overlay) {
        res.json({ available: false, reason: 'not_built' });
        return;
      }
      res.json({ available: true, overlay });
    } catch (err) {
      res.status(500).json({
        available: false,
        error: err instanceof Error ? err.message : '無法讀取本機動詞私有考據層。',
      });
    }
  });

  router.post('/api/tangut-lexicon/verb-overlay/rebuild', ctx.requireLocalHostAdmin, (_req, res) => {
    try {
      const overlay = rebuildVerbPrivateOverlay();
      res.json({ available: true, overlay });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '重掃本機書庫動詞考據失敗。',
      });
    }
  });

  router.put('/api/tangut-lexicon/verb-overlay/entry', ctx.requireLocalHostAdmin, (req, res) => {
    try {
      const stemA = requireString(req.body, 'stemA', {
        maxLength: 32,
        message: '缺少動詞詞幹（stemA）。',
      });
      const status = optionalEnum(req.body, 'status', [
        'verified',
        'scholarly',
        'draft',
      ]) as VerbVerificationStatus | undefined;
      const result = updateVerbOverlayEntry({
        stemA,
        status,
        resetManualStatus: Boolean(req.body?.resetManualStatus),
        manualNote: optionalString(req.body, 'manualNote', { maxLength: 4000, trim: false }),
        manualRef: optionalString(req.body, 'manualRef', { maxLength: 500, trim: false }),
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      if (respondValidationError(res, err)) return;
      res.status(400).json({
        error: err instanceof Error ? err.message : '更新本機動詞審定狀態失敗。',
      });
    }
  });

  return router;
}
