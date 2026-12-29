import { Router } from 'express';
import { type RouteContext, extractArticleFromHtml, initSse, sendSse } from './context.js';
import { optionalNumber, optionalString, respondValidationError } from '../validation.js';
import * as fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import { splitTextIntoSections } from '../bilingualParser.js';
import { optimizeDocumentLayout } from '../layoutOptimizer.js';
import { createZeroTokenTask, extractPdfPagesLocallyAsync } from '../bridgeService.js';
import { getCachedDwBlogs, syncDwBlogs, type DwBlogSourceId } from '../dwBlogsService.js';
import { inspectPdfBuffer, polishDictatedText, slicePdfToBase64, transcribeAndPolishAudio } from '../geminiService.js';
import { formatDwBlogHmstTitle, generateHmstCitation, searchKnowledgeBase, searchReaderLibrary, streamKnowledgeBaseAsk, syncDocumentsToGeminiCloud } from '../knowledgeBaseService.js';
import { exportLiteratureReviewMarkdown, streamGenerateLiteratureReview } from '../literatureReviewService.js';
import { getLocalOllamaStatus } from '../openaiCompatService.js';
import { applyExtractedStyleGuide, detectHmstVersionLabel, getStyleGuide, refreshStyleGuideFromDocumentWithApi, saveStyleGuide } from '../styleGuideService.js';
import { ADVISOR_BLOGS_FOLDER_ID, getDocument, getFolders, getKbSessions, getLiteratureReviews, getNotes, getPdfPath, getSettings, getStandaloneNotes, hasPrivateDwBlogsFolder, listDocuments, reorderFolders, saveDocument, saveFolders, saveKbSessions, saveLiteratureReviews, saveNotes, savePdfBuffer, saveStandaloneNotes } from '../storage.js';
import { notifyDataChanged, scheduleQuietCloudPush } from '../syncService.js';
import type { BookmarkLink, DocumentRecord, FolderRecord, KbMessage, KbSession, LiteratureReviewRecord, ReviewDiscipline, ReviewOrganizationMode, StandaloneNote } from '../types.js';
export function createNotesAndLibraryRouter(ctx: RouteContext): Router {
  const router = Router();
  // --- Personal Notes & Bookmarks Hub ("我的筆記" Folder) ---
  router.get('/api/notes-hub', (_req, res) => {
    const summaries = listDocuments();
    const paragraphNotes: Array<{
      docId: string;
      docTitle: string;
      paragraphId: string;
      paragraphIndex: number;
      source: string;
      translation: string;
      bookmarked: boolean;
      userNote: string;
      tags: string[];
      geminiReplyCount: number;
      geminiPreview?: string;
      updatedAt: string;
    }> = [];

    for (const s of summaries) {
      // Fast skip: documents with zero AI notes, user notes, and bookmarks never contribute to notes-hub
      if ((s.noteCount || 0) === 0 && (s.userNoteCount || 0) === 0 && (s.bookmarkCount || 0) === 0) {
        continue;
      }
      const doc = getDocument(s.id);
      if (!doc) continue;
      const aiNotes = getNotes(doc.id);
      for (const p of doc.paragraphs) {
        const thread = aiNotes[p.id];
        const geminiReplyCount = thread
          ? thread.messages.filter((m) => m.role === 'assistant').length
          : 0;
        const hasUserNote = Boolean(p.userNote?.trim());
        if (hasUserNote || p.bookmarked || geminiReplyCount > 0) {
          const lastAi = thread?.messages
            .filter((m) => m.role === 'assistant')
            .slice(-1)[0];
          paragraphNotes.push({
            docId: doc.id,
            docTitle: doc.title,
            paragraphId: p.id,
            paragraphIndex: p.index,
            source: p.source,
            translation: p.translation,
            bookmarked: Boolean(p.bookmarked),
            userNote: p.userNote || '',
            tags: p.tags || [],
            geminiReplyCount,
            geminiPreview: lastAi?.content.slice(0, 260),
            updatedAt: p.userNoteUpdatedAt || lastAi?.createdAt || doc.updatedAt,
          });
        }
      }
    }

    paragraphNotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const standaloneNotes = getStandaloneNotes();

    res.json({
      paragraphNotes,
      standaloneNotes,
      counts: {
        total: paragraphNotes.length + standaloneNotes.length,
        userNotes: paragraphNotes.filter((n) => Boolean(n.userNote.trim())).length,
        bookmarks: paragraphNotes.filter((n) => n.bookmarked).length,
        geminiNotes: paragraphNotes.filter((n) => n.geminiReplyCount > 0).length,
        standalone: standaloneNotes.length,
      },
    });
  });

  router.get('/api/notes-hub/export', (_req, res) => {
    const summaries = listDocuments();
    const standaloneNotes = getStandaloneNotes();
    const lines: string[] = [
      '---',
      'title: "Vyutpatti 我的研讀筆記與書籤合集"',
      'tags: [vyutpatti, philology-notes, bookmarks]',
      `exported_at: ${new Date().toISOString()}`,
      '---',
      '',
      '# Vyutpatti 我的研讀筆記與書籤合集',
      '',
    ];

    if (standaloneNotes.length > 0) {
      lines.push('## 獨立研讀筆記', '');
      for (const sn of standaloneNotes) {
        lines.push(`### ${sn.title}`);
        if (sn.tags.length > 0) lines.push(`標籤：${sn.tags.map((t) => `#${t}`).join(' ')}`);
        lines.push('', sn.content, '', '---', '');
      }
    }

    lines.push('## 各篇論文段落筆記與書籤', '');
    for (const s of summaries) {
      const doc = getDocument(s.id);
      if (!doc) continue;
      const marked = doc.paragraphs.filter((p) => p.bookmarked || Boolean(p.userNote?.trim()));
      if (marked.length === 0) continue;
      lines.push(`### ${doc.title}`, '');
      for (const p of marked) {
        const tagStr = p.tags && p.tags.length > 0 ? ` ${p.tags.map((t) => `#${t}`).join(' ')}` : '';
        lines.push(`#### §${p.index + 1}${p.bookmarked ? ' ★ 書籤' : ''}${tagStr}`, '');
        if (p.source) lines.push(`> ${p.source.replace(/\n/g, '\n> ')}`, '>');
        if (p.translation) lines.push(`> ${p.translation.replace(/\n/g, '\n> ')}`, '');
        if (p.userNote?.trim()) {
          lines.push('**我的筆記：**', '', p.userNote.trim(), '');
        }
      }
    }

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent('Vyutpatti_我的筆記與書籤.md')}`,
    );
    res.send(lines.join('\n'));
  });

  router.post('/api/standalone-notes', (req, res) => {
    try {
      const title = optionalString(req.body, 'title', { maxLength: 300 }) || '未命名研讀筆記';
      const content = optionalString(req.body, 'content', { maxLength: 500_000 }) || '';
      const tags = Array.isArray(req.body?.tags)
        ? req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 64)
        : [];
      const now = new Date().toISOString();
      const note: StandaloneNote = {
        id: `sn-${uuidv4().slice(0, 8)}`,
        title,
        content,
        tags,
        linkedDocId: optionalString(req.body, 'linkedDocId', { maxLength: 128 }),
        linkedDocTitle: optionalString(req.body, 'linkedDocTitle', { maxLength: 300 }),
        linkedParagraphId: optionalString(req.body, 'linkedParagraphId', { maxLength: 128 }),
        linkedParagraphIndex: optionalNumber(req.body, 'linkedParagraphIndex', { min: 0, max: 100_000 }),
        createdAt: now,
        updatedAt: now,
      };
      const all = getStandaloneNotes();
      all.unshift(note);
      saveStandaloneNotes(all);
      res.json({ note, standaloneNotes: all });
    } catch (err) {
      if (respondValidationError(res, err)) return;
      res.status(500).json({ error: err instanceof Error ? err.message : '新增獨立筆記失敗。' });
    }
  });

  router.patch('/api/standalone-notes/:id', (req, res) => {
    const all = getStandaloneNotes();
    const note = all.find((n) => n.id === req.params.id);
    if (!note) {
      res.status(404).json({ error: '找不到此筆記。' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      note.title = req.body.title.trim();
    }
    if (typeof req.body?.content === 'string') {
      note.content = req.body.content;
    }
    if (Array.isArray(req.body?.tags)) {
      note.tags = req.body.tags.map((t: unknown) => String(t).trim()).filter(Boolean);
    }
    note.updatedAt = new Date().toISOString();
    saveStandaloneNotes(all);
    res.json({ note, standaloneNotes: all });
  });

  router.delete('/api/standalone-notes/:id', (req, res) => {
    const next = getStandaloneNotes().filter((n) => n.id !== req.params.id);
    saveStandaloneNotes(next);
    res.json({ ok: true, standaloneNotes: next });
  });

  // --- HMST (Hamburg Manual of Style for Tibetology) Auto-Citation ---
  router.post('/api/ai/format-hmst', async (req, res) => {
    try {
      const { rawText, fallbackTitle, authors, sourceUrl } = req.body || {};
      const result = await generateHmstCitation({
        rawText: typeof rawText === 'string' ? rawText : undefined,
        fallbackTitle: typeof fallbackTitle === 'string' ? fallbackTitle : undefined,
        authors: typeof authors === 'string' ? authors : undefined,
        sourceUrl: typeof sourceUrl === 'string' ? sourceUrl : undefined,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'HMST 引著格式生成失敗。',
      });
    }
  });

  router.post('/api/documents/:id/format-hmst', async (req, res) => {
    try {
      const doc = getDocument(req.params.id);
      if (!doc) {
        res.status(404).json({ error: '找不到此文獻。' });
        return;
      }

      let pdfFirstPageBase64: string | undefined;
      const pdfPath = getPdfPath(doc.id);
      if (pdfPath && doc.paragraphs.length < 2) {
        try {
          const sliced = await slicePdfToBase64(fs.readFileSync(pdfPath), 1, 1);
          pdfFirstPageBase64 = sliced.base64;
        } catch {
          // ignore
        }
      }

      const snippet = doc.paragraphs
        .slice(0, 6)
        .map((p) => p.source || p.translation)
        .join('\n\n');

      const result = await generateHmstCitation({
        rawText: snippet,
        pdfFirstPageBase64,
        fallbackTitle: doc.title,
        authors: doc.authors,
        sourceUrl: doc.sourceUrl,
      });

      doc.title = result.hmstTitle;
      doc.citation = result.hmstTitle;
      if (result.authors) doc.authors = result.authors;
      saveDocument(doc);

      res.json({ document: doc, hmstTitle: result.hmstTitle });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'HMST 引著格式化失敗。',
      });
    }
  });

  // --- Zero-Token Auto Table Alignment & PPT/PDF Messy-Layout Optimization ---
  router.post('/api/documents/:id/optimize-layout', (req, res) => {
    try {
      const doc = getDocument(req.params.id);
      if (!doc) {
        res.status(404).json({ error: '找不到此文獻。' });
        return;
      }

      const result = optimizeDocumentLayout(doc);
      if (result.changedCount > 0) {
        saveDocument(result.document);
      }

      res.json({
        ok: true,
        document: result.document,
        changedCount: result.changedCount,
        tablesAligned: result.tablesAligned,
        slidesFixed: result.slidesFixed,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '排版自動整理失敗。',
      });
    }
  });

  // --- NotebookLM Knowledge Base: Search, Sessions, Cloud Sync, Multi-Doc Chat ---
  router.get('/api/kb/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    const docIdsParam = String(req.query.docIds || '').trim();
    const docIds = docIdsParam ? docIdsParam.split(',').filter(Boolean) : undefined;
    const hits = searchKnowledgeBase(q, docIds, 80);
    res.json({ query: q, hits });
  });

  router.get('/api/reader/search', (req, res) => {
    const q = String(req.query.q || '').trim();
    const rawScope = String(req.query.scope || 'all').trim();
    const scope: 'all' | 'metadata' | 'fulltext' =
      rawScope === 'metadata' || rawScope === 'fulltext' ? rawScope : 'all';
    const folderId = String(req.query.folderId || '').trim() || undefined;
    const maxMatchesPerDoc = Math.min(Math.max(Number(req.query.maxMatchesPerDoc) || 5, 1), 20);
    const result = searchReaderLibrary({
      query: q,
      scope,
      folderId,
      maxMatchesPerDoc,
    });
    res.json(result);
  });

  router.get('/api/kb/sessions', (_req, res) => {
    res.json({ sessions: getKbSessions() });
  });

  router.post('/api/kb/sessions', (req, res) => {
    const sessions = getKbSessions();
    const selectedDocIds = Array.isArray(req.body?.selectedDocIds)
      ? req.body.selectedDocIds.map(String)
      : listDocuments().map((d) => d.id);
    const title = String(req.body?.title || '').trim() || '新跨文獻研究對話';
    const session: KbSession = {
      id: `kb-${uuidv4().slice(0, 8)}`,
      title,
      selectedDocIds,
      messages: [],
      updatedAt: new Date().toISOString(),
    };
    sessions.unshift(session);
    saveKbSessions(sessions);
    res.json({ session, sessions });
  });

  router.delete('/api/kb/sessions/:id', (req, res) => {
    const sessions = getKbSessions().filter((s) => s.id !== req.params.id);
    saveKbSessions(sessions);
    res.json({ ok: true, sessions });
  });

  router.post('/api/kb/sync-cloud', async (req, res) => {
    try {
      const docIds = Array.isArray(req.body?.docIds) ? req.body.docIds.map(String) : undefined;
      const result = await syncDocumentsToGeminiCloud(docIds);
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '同步至 Google 雲端知識庫失敗。',
      });
    }
  });

  router.post('/api/kb/ask', async (req, res) => {
    const settings = getSettings();
    const {
      sessionId,
      question,
      selectedDocIds = [],
      model = settings.defaultModel || 'gemini-4-neon',
      thinkingLevel = settings.defaultThinkingLevel || 'medium',
      useCloudStore = false,
      useGoogleSearch = false,
      useLocalOllama = false,
      localOllamaModel,
    } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: '請輸入跨文獻提問。' });
      return;
    }

    const docIds = Array.isArray(selectedDocIds) ? selectedDocIds.map(String) : [];
    if (docIds.length === 0 && !useCloudStore) {
      res.status(400).json({ error: '請先勾選至少一篇知識庫文獻，或啟用 Google 雲端語義索引。' });
      return;
    }

    const sessions = getKbSessions();
    let session = sessions.find((s) => s.id === sessionId);
    const isNewSession = !session;
    if (!session) {
      session = {
        id: `kb-${uuidv4().slice(0, 8)}`,
        title: question.trim().slice(0, 32),
        selectedDocIds: docIds,
        messages: [],
        updatedAt: new Date().toISOString(),
      };
      sessions.unshift(session);
    }

    // If selected sources changed, reset interaction chain so Gemini gets the updated source bundle
    const sameSources =
      session.selectedDocIds.length === docIds.length &&
      session.selectedDocIds.every((id) => docIds.includes(id));
    const previousInteractionId = sameSources ? session.lastInteractionId : undefined;
    session.selectedDocIds = docIds;

    const userMsg: KbMessage = {
      id: `kbm-${uuidv4().slice(0, 8)}`,
      role: 'user',
      content: question.trim(),
      createdAt: new Date().toISOString(),
    };

    initSse(res);

    try {
      const result = await streamKnowledgeBaseAsk({
        question: question.trim(),
        selectedDocIds: docIds,
        model: String(model),
        thinkingLevel,
        useCloudStore: Boolean(useCloudStore),
        useGoogleSearch: Boolean(useGoogleSearch),
        useLocalOllama: Boolean(useLocalOllama),
        localOllamaModel: typeof localOllamaModel === 'string' ? localOllamaModel : undefined,
        previousInteractionId,
        onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
        onThoughtDelta: (thought) => sendSse(res, 'thought', { text: thought }),
        onCitations: (citations) => sendSse(res, 'citations', { citations }),
      });

      const assistantMsg: KbMessage = {
        id: `kbm-${uuidv4().slice(0, 8)}`,
        role: 'assistant',
        content: result.fullText,
        model: result.modelUsed || String(model),
        thoughtSummary: result.thoughtSummary || undefined,
        sources: result.sources,
        citations: result.citations.length > 0 ? result.citations : undefined,
        usedCloudStore: result.usedCloudStore,
        createdAt: new Date().toISOString(),
      };

      if (isNewSession || session.messages.length === 0) {
        session.title = question.trim().slice(0, 36);
      }
      session.lastInteractionId = result.interactionId || session.lastInteractionId;
      session.messages.push(userMsg, assistantMsg);
      session.updatedAt = new Date().toISOString();

      const ordered = [session, ...sessions.filter((s) => s.id !== session!.id)];
      saveKbSessions(ordered);

      sendSse(res, 'done', { session, sessions: ordered });
    } catch (err) {
      sendSse(res, 'error', {
        error: err instanceof Error ? err.message : '知識庫檢索問答失敗。',
      });
    } finally {
      res.end();
    }
  });

  // --- Voice Dictation & Typeless-Style Academic Polishing ---
  router.get('/api/voice/local-status', async (_req, res) => {
    try {
      const status = await getLocalOllamaStatus();
      res.json(status);
    } catch {
      res.json({ running: false, baseUrl: 'http://127.0.0.1:11434', models: [], recommendedModel: null });
    }
  });

  router.post('/api/voice/transcribe', ctx.upload.single('audio'), async (req, res) => {
    try {
      let audioBase64 = '';
      let mimeType = '';
      if (req.file?.buffer) {
        audioBase64 = req.file.buffer.toString('base64');
        mimeType = req.file.mimetype || String(req.body?.mimeType || 'audio/webm');
      } else if (typeof req.body?.audioBase64 === 'string' && req.body.audioBase64.trim()) {
        audioBase64 = req.body.audioBase64.trim();
        mimeType = String(req.body?.mimeType || 'audio/webm');
      }

      if (!audioBase64) {
        res.status(400).json({ error: '未收到錄音檔，請重新錄製後再試。' });
        return;
      }

      const mode = req.body?.mode === 'dictate' ? 'dictate' : 'ask';
      const contextHint = typeof req.body?.contextHint === 'string' ? req.body.contextHint : undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : undefined;

      const result = await transcribeAndPolishAudio({
        audioBase64,
        mimeType,
        mode,
        contextHint,
        model,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '語音辨識與潤飾失敗。',
      });
    }
  });

  router.post('/api/voice/polish', async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
      if (!rawText.trim()) {
        res.status(400).json({ error: '請提供欲潤飾的口述文字。' });
        return;
      }
      const mode = req.body?.mode === 'dictate' ? 'dictate' : 'ask';
      const contextHint = typeof req.body?.contextHint === 'string' ? req.body.contextHint : undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : undefined;
      const useLocalOllama = Boolean(req.body?.useLocalOllama);
      const localOllamaModel =
        typeof req.body?.localOllamaModel === 'string' ? req.body.localOllamaModel : undefined;

      const result = await polishDictatedText({
        rawText,
        mode,
        contextHint,
        model,
        useLocalOllama,
        localOllamaModel,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '語音文字潤飾失敗。',
      });
    }
  });

  // --- DW's Blogs Feed & 1-Click Translation Pipeline ---
  function enrichDwPosts(cache: ReturnType<typeof getCachedDwBlogs>) {
    const docs = listDocuments();
    const docByUrl = new Map(docs.filter((d) => d.sourceUrl).map((d) => [d.sourceUrl!, d]));
    const posts = (cache?.posts || []).map((post) => {
      const existing = docByUrl.get(post.url);
      return {
        id: post.id,
        sourceId: post.sourceId,
        sourceName: post.sourceName,
        title: post.title,
        url: post.url,
        publishedAt: post.publishedAt,
        excerpt: post.excerpt,
        hasFullContent: post.markdownContent.length > 120,
        existingDocId: existing?.id,
        translatedParagraphCount: existing?.paragraphCount || 0,
        remainingSections: existing?.textQueue?.remainingCount || 0,
      };
    });
    return {
      updatedAt: cache?.updatedAt || null,
      errors: cache?.errors || [],
      posts,
    };
  }

  router.get('/api/dw-blogs', async (req, res) => {
    if (!hasPrivateDwBlogsFolder()) {
      res.status(404).json({ error: '此內部博客功能未在此書庫啟用。' });
      return;
    }
    const refresh = req.query.refresh === '1';
    let cache = getCachedDwBlogs();
    if (!cache || refresh) {
      cache = await syncDwBlogs({ page: 1, perPage: 25, source: 'all', append: false });
    }
    res.json(enrichDwPosts(cache));
  });

  router.post('/api/dw-blogs/sync', async (req, res) => {
    if (!hasPrivateDwBlogsFolder()) {
      res.status(404).json({ error: '此內部博客功能未在此書庫啟用。' });
      return;
    }
    const page = Math.max(1, Number(req.body?.page) || 1);
    const perPage = Math.max(5, Math.min(50, Number(req.body?.perPage) || 25));
    const source = (req.body?.source || 'all') as DwBlogSourceId | 'all';
    const append = Boolean(req.body?.append);

    const cache = await syncDwBlogs({ page, perPage, source, append });
    res.json(enrichDwPosts(cache));
  });

  router.post('/api/dw-blogs/prepare-translation', async (req, res) => {
    if (!hasPrivateDwBlogsFolder()) {
      res.status(404).json({ error: '此內部博客功能未在此書庫啟用。' });
      return;
    }
    try {
      const postId = String(req.body?.postId || '').trim();
      const cache = getCachedDwBlogs();
      const post = cache?.posts.find((p) => p.id === postId);

      if (!post) {
        res.status(404).json({ error: '找不到此博客文章，請先點擊「同步最新文章」。' });
        return;
      }

      // Check if this post already has a bilingual document
      const existingSummary = listDocuments().find((d) => d.sourceUrl === post.url);
      if (existingSummary) {
        const existingDoc = getDocument(existingSummary.id);
        if (existingDoc) {
          res.json({ document: existingDoc, alreadyExists: true });
          return;
        }
      }

      let contentMd = post.markdownContent;
      // If feed content looks like a short excerpt, fetch the full article page
      if (!contentMd || contentMd.length < 220) {
        try {
          const pageRes = await fetch(post.url, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36',
            },
            redirect: 'follow',
            signal: AbortSignal.timeout(15000),
          });
          if (pageRes.ok) {
            const html = await pageRes.text();
            const extracted = extractArticleFromHtml(html);
            if (extracted.text.length > contentMd.length) {
              contentMd = extracted.text;
            }
          }
        } catch {
          // Use cached feed content as fallback
        }
      }

      if (!contentMd || contentMd.trim().length < 20) {
        res.status(400).json({ error: '此篇文章正文過短或為純圖片貼文，無法自動擷取文本。' });
        return;
      }

      const fullMarkdown = `# ${post.title}\n\n${contentMd}`;
      const sections = splitTextIntoSections(fullMarkdown, 4200);
      const now = new Date().toISOString();
      const hmstTitle = formatDwBlogHmstTitle(post.title, post.sourceName, post.publishedAt);

      const doc: DocumentRecord = {
        id: `dw-${uuidv4().slice(0, 10)}`,
        title: hmstTitle,
        authors: 'Dorji Wangchuk',
        citation: hmstTitle,
        sourceLang: 'mixed',
        domain: 'buddhist_philology',
        folderId: ADVISOR_BLOGS_FOLDER_ID,
        sourceUrl: post.url,
        createdAt: now,
        updatedAt: now,
        originType: 'text',
        textQueue: {
          remainingSections: sections,
          totalSections: sections.length,
          translatedSections: 0,
        },
        paragraphs: [],
      };

      saveDocument(doc);
      saveNotes(doc.id, {});
      res.json({ document: doc, alreadyExists: false });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? `準備翻譯失敗：${err.message}` : '準備翻譯失敗。',
      });
    }
  });

  // --- Folders & Bookmark Collections ---
  router.get('/api/folders', (_req, res) => {
    res.json({ folders: getFolders() });
  });

  router.post('/api/folders', (req, res) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: '請輸入收藏夾名稱。' });
      return;
    }
    const folders = getFolders();
    const folder: FolderRecord = {
      id: `folder-${uuidv4().slice(0, 8)}`,
      name,
      links: [],
      createdAt: new Date().toISOString(),
    };
    folders.push(folder);
    saveFolders(folders);
    res.json({ folder, folders });
  });

  router.put('/api/folders/reorder', (req, res) => {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.map(String)
      : [];
    const folders = reorderFolders(orderedIds);
    res.json({ folders });
  });

  router.patch('/api/folders/:id', (req, res) => {
    const folders = getFolders();
    const folder = folders.find((f) => f.id === req.params.id);
    if (!folder) {
      res.status(404).json({ error: '找不到此收藏夾。' });
      return;
    }
    const name = String(req.body?.name || '').trim();
    if (name) folder.name = name;
    saveFolders(folders);
    res.json({ folder, folders });
  });

  router.delete('/api/folders/:id', (req, res) => {
    const folders = getFolders();
    const next = folders.filter((f) => f.id !== req.params.id);
    if (next.length === folders.length) {
      res.status(404).json({ error: '找不到此收藏夾。' });
      return;
    }
    saveFolders(next);
    // Move documents inside deleted folder back to uncategorized
    for (const summary of listDocuments()) {
      if (summary.folderId === req.params.id) {
        const full = getDocument(summary.id);
        if (full) {
          delete full.folderId;
          saveDocument(full);
        }
      }
    }
    res.json({ ok: true, folders: next });
  });

  router.post('/api/folders/:id/links', (req, res) => {
    const folders = getFolders();
    const folder = folders.find((f) => f.id === req.params.id);
    if (!folder) {
      res.status(404).json({ error: '找不到此收藏夾。' });
      return;
    }
    const rawUrl = String(req.body?.url || '').trim();
    if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
      res.status(400).json({ error: '請輸入有效的 http:// 或 https:// 網址。' });
      return;
    }
    let fallbackTitle = rawUrl;
    try {
      fallbackTitle = new URL(rawUrl).hostname.replace(/^www\./, '');
    } catch {
      // ignore
    }
    const title = String(req.body?.title || '').trim() || fallbackTitle;
    const note = String(req.body?.note || '').trim() || undefined;
    const link: BookmarkLink = {
      id: `link-${uuidv4().slice(0, 8)}`,
      title,
      url: rawUrl,
      note,
      createdAt: new Date().toISOString(),
    };
    folder.links.push(link);
    saveFolders(folders);
    res.json({ link, folders });
  });

  router.delete('/api/folders/:id/links/:linkId', (req, res) => {
    const folders = getFolders();
    const folder = folders.find((f) => f.id === req.params.id);
    if (!folder) {
      res.status(404).json({ error: '找不到此收藏夾。' });
      return;
    }
    folder.links = folder.links.filter((l) => l.id !== req.params.linkId);
    saveFolders(folders);
    res.json({ ok: true, folders });
  });

  // --- Literature Review Studio (Chronological Exegetical History, Genealogy & Thematic Synthesis) ---
  router.get('/api/reviews', (_req, res) => {
    res.json({ reviews: getLiteratureReviews() });
  });

  router.post('/api/reviews/generate', async (req, res) => {
    const settings = getSettings();
    const {
      docIds = [],
      topic = '',
      title = '',
      organizationMode = 'both',
      discipline = 'auto',
      includeUserNotes = true,
      useGoogleSearch = false,
      model = settings.defaultModel || 'gemini-4-neon',
      thinkingLevel = settings.defaultThinkingLevel || 'medium',
    } = req.body || {};

    const cleanDocIds = Array.isArray(docIds) ? docIds.map(String).filter(Boolean) : [];
    if (cleanDocIds.length === 0) {
      res.status(400).json({ error: '請至少勾選一篇要納入文獻綜述的文章。' });
      return;
    }

    const safeOrg: ReviewOrganizationMode =
      organizationMode === 'chronological' || organizationMode === 'thematic' ? organizationMode : 'both';
    const safeDiscipline: ReviewDiscipline =
      discipline === 'buddhist_studies' || discipline === 'linguistics' || discipline === 'general'
        ? discipline
        : 'auto';

    initSse(res);

    try {
      sendSse(res, 'status', {
        message: `正在彙整 ${cleanDocIds.length} 篇文獻並梳理年代考釋史與學術譜系…`,
      });

      const result = await streamGenerateLiteratureReview({
        docIds: cleanDocIds,
        topic: String(topic || '').trim() || undefined,
        organizationMode: safeOrg,
        discipline: safeDiscipline,
        includeUserNotes: Boolean(includeUserNotes),
        useGoogleSearch: Boolean(useGoogleSearch),
        model: String(model),
        thinkingLevel,
        onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
        onThoughtDelta: (thought) => sendSse(res, 'thought', { text: thought }),
        onCitations: (citations) => sendSse(res, 'citations', { citations }),
      });

      const now = new Date().toISOString();
      const defaultTitle = String(topic || '').trim()
        ? `文獻綜述：${String(topic).trim()}`
        : `文獻綜述（${result.selectedDocTitles.length} 篇 · ${now.slice(0, 10)}）`;

      const record: LiteratureReviewRecord = {
        id: `rev-${uuidv4().slice(0, 8)}`,
        title: String(title || '').trim() || defaultTitle,
        topic: String(topic || '').trim() || undefined,
        selectedDocIds: cleanDocIds,
        selectedDocTitles: result.selectedDocTitles,
        organizationMode: safeOrg,
        discipline: safeDiscipline,
        includeUserNotes: Boolean(includeUserNotes),
        usedGoogleSearch: Boolean(useGoogleSearch),
        model: String(model),
        content: result.fullText,
        thoughtSummary: result.thoughtSummary || undefined,
        citations: result.citations.length > 0 ? result.citations : undefined,
        createdAt: now,
        updatedAt: now,
      };

      const existing = getLiteratureReviews();
      const updated = saveLiteratureReviews([record, ...existing]);
      sendSse(res, 'done', { review: record, reviews: updated });
    } catch (err) {
      sendSse(res, 'error', {
        error: err instanceof Error ? err.message : '文獻綜述生成失敗。',
      });
    } finally {
      res.end();
    }
  });

  router.patch('/api/reviews/:id', (req, res) => {
    const all = getLiteratureReviews();
    const target = all.find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: '找不到此文獻綜述。' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) {
      target.title = req.body.title.trim();
    }
    if (typeof req.body?.content === 'string') {
      target.content = req.body.content;
    }
    target.updatedAt = new Date().toISOString();
    const updated = saveLiteratureReviews(all);
    res.json({ review: target, reviews: updated });
  });

  router.delete('/api/reviews/:id', (req, res) => {
    const next = getLiteratureReviews().filter((r) => r.id !== req.params.id);
    const updated = saveLiteratureReviews(next);
    res.json({ ok: true, reviews: updated });
  });

  router.get('/api/reviews/:id/export', (req, res) => {
    const target = getLiteratureReviews().find((r) => r.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: '找不到此文獻綜述。' });
      return;
    }
    const md = exportLiteratureReviewMarkdown(target);
    const safeTitle = target.title.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 80) || 'Vyutpatti_文獻綜述';
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(`${safeTitle}.md`)}`,
    );
    res.send(md);
  });

  // --- Living HMST Style Guide Routes ---
  router.get('/api/style-guide', (_req, res) => {
    try {
      const guide = getStyleGuide();
      res.json({ styleGuide: guide });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '無法讀取 HMST 規範。' });
    }
  });

  router.put('/api/style-guide', (req, res) => {
    try {
      const current = getStyleGuide();
      const body = req.body || {};
      const next = {
        ...current,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : current.enabled,
        versionLabel:
          typeof body.versionLabel === 'string' && body.versionLabel.trim()
            ? body.versionLabel.trim()
            : current.versionLabel,
        linkedDocId:
          typeof body.linkedDocId === 'string' ? body.linkedDocId || undefined : current.linkedDocId,
        linkedDocTitle:
          typeof body.linkedDocTitle === 'string'
            ? body.linkedDocTitle || undefined
            : current.linkedDocTitle,
        customAddendum:
          typeof body.customAddendum === 'string' ? body.customAddendum : current.customAddendum,
        promptPacks:
          body.promptPacks && typeof body.promptPacks === 'object'
            ? { ...current.promptPacks, ...body.promptPacks }
            : current.promptPacks,
        sections:
          body.sections && typeof body.sections === 'object'
            ? { ...current.sections, ...body.sections }
            : current.sections,
      };
      const saved = saveStyleGuide(next);
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ styleGuide: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '儲存 HMST 規範失敗。' });
    }
  });

  router.post('/api/style-guide/refresh', async (req, res) => {
    try {
      const docId = typeof req.body?.docId === 'string' ? req.body.docId : undefined;
      const saved = await refreshStyleGuideFromDocumentWithApi(docId);
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ styleGuide: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '重新萃取 HMST 規範失敗。' });
    }
  });

  router.post('/api/style-guide/import', (req, res) => {
    try {
      const extracted = req.body?.styleGuide;
      if (!extracted || typeof extracted !== 'object') {
        res.status(400).json({ error: '缺少有效的規範 JSON。' });
        return;
      }
      const saved = applyExtractedStyleGuide(
        extracted,
        req.body?.linkedDoc,
        req.body?.source || 'antigravity',
        req.body?.note,
      );
      notifyDataChanged('all');
      scheduleQuietCloudPush();
      res.json({ styleGuide: saved });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '匯入 HMST 規範失敗。' });
    }
  });

  // Replace source PDF on an existing document (ideal for periodic HMST updates without losing bookmarks/notes!)
  router.post('/api/documents/:id/replace-pdf', ctx.upload.single('file'), async (req, res) => {
    try {
      const doc = getDocument(req.params.id);
      if (!doc) {
        res.status(404).json({ error: '找不到指定文獻。' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: '請上傳新的 PDF 檔案。' });
        return;
      }
      const pdfMeta = await inspectPdfBuffer(req.file.buffer);
      savePdfBuffer(doc.id, req.file.buffer);
      const pdfPath = getPdfPath(doc.id) || undefined;

      let detectedVersion: string | undefined;
      if (pdfPath) {
        try {
          const pages = await extractPdfPagesLocallyAsync(pdfPath);
          if (pages.length > 0) {
            detectedVersion = detectHmstVersionLabel(
              pages
                .slice(0, 2)
                .map((p) => p.text)
                .join('\n'),
            );
          }
        } catch {
          // ignore if PDF has no extractable text layer
        }
      }

      const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      doc.pdfInfo = {
        filename: originalName,
        totalPages: pdfMeta.totalPages,
        translatedUntilPage: 0,
        pagesPerBatch: doc.pdfInfo?.pagesPerBatch || 5,
      };
      if (detectedVersion && /HMST|Hamburg Manual of Style/i.test(doc.title)) {
        doc.title = doc.title.replace(
          /version of [A-Za-z]+\s+\d{1,2},\s+\d{4}/i,
          `version of ${detectedVersion}`,
        );
        if (doc.citation) {
          doc.citation = doc.citation.replace(
            /version of [A-Za-z]+\s+\d{1,2},\s+\d{4}/i,
            `version of ${detectedVersion}`,
          );
        }
      }
      doc.updatedAt = new Date().toISOString();
      saveDocument(doc);

      const zeroToken = String(req.body?.zeroToken || 'true') === 'true';
      let bridgeTask = null;
      if (zeroToken) {
        bridgeTask = await createZeroTokenTask({
          docId: doc.id,
          title: doc.title,
          action: 'update_hmst',
          instruction:
            String(req.body?.instruction || '').trim() ||
            `更新新版 HMST（${detectedVersion || originalName}，共 ${pdfMeta.totalPages} 頁）：保留原書籤與筆記，完整對照翻譯全部頁面並標註精確頁碼與腳註，同時重新萃取最新規範同步寫入 style_guide.json。`,
          uploadedPdfPath: pdfPath,
        });
      }

      notifyDataChanged('documents', doc.id);
      scheduleQuietCloudPush();
      res.json({
        document: doc,
        totalPages: pdfMeta.totalPages,
        detectedVersion,
        bridgeTask,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : '更新 PDF 檔案失敗。' });
    }
  });
  return router;
}
