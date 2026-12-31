import { Router } from 'express';
import { type RouteContext, extractArticleFromHtml, initSse, sendSse } from './context.js';
import { safeFetchExternalHtml } from '../security.js';
import { optionalString, requireString, respondValidationError } from '../validation.js';
import * as fs from 'node:fs';
import { v4 as uuidv4 } from 'uuid';
import { exportBilingualMarkdown, exportObsidianNotesMarkdown, parseBilingualMarkdown, parseGeminiPairOutput, splitTextIntoSections } from '../bilingualParser.js';
import { inspectPdfBuffer, slicePdfToBase64, streamParagraphTutor, streamTranslatePdfBatch, streamTranslateTextSection } from '../geminiService.js';
import { syncParagraphGlossToCorpus } from '../grammarKbService.js';
import { generateHmstCitation } from '../knowledgeBaseService.js';
import { extractHeuristicOutline, generateAiOutline } from '../outlineService.js';
import { applyPhoneticGlossaryToDocument, extractPhoneticGlossaryHeuristic, extractPhoneticGlossaryWithAi, formatWylieHmst, inferHmstCategory, normalizeHmstWylieRaw } from '../phoneticGlossaryService.js';
import { ADVISOR_BLOGS_FOLDER_ID, deleteDocument, ensureTagsRegistered, getDocument, getNotes, getPdfPath, getSettings, getTags, listDocuments, reorderDocuments, resolveApiKey, saveDocument, saveDocumentOutline, saveNotes, savePdfBuffer, saveReadingProgress, saveTags } from '../storage.js';
import { notifyDataChanged, scheduleQuietCloudPush } from '../syncService.js';
import type { DocumentRecord, DomainFocus, NoteMessage, OutlineItem, TagRecord, TutorMode } from '../types.js';
import { extractWordToAcademicMarkdown } from '../wordParser.js';
export function createDocumentsAndImportRouter(ctx: RouteContext): Router {
  const router = Router();
  // --- Documents CRUD ---
  router.get('/api/documents', (_req, res) => {
    res.json({ documents: listDocuments() });
  });

  router.put('/api/documents/reorder', (req, res) => {
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.map(String)
      : [];
    const documents = reorderDocuments(orderedIds);
    res.json({ documents });
  });

  router.get('/api/documents/:id', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const notes = getNotes(doc.id);
    res.json({ document: doc, notes });
  });

  router.post('/api/documents/:id/outline', async (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const useHeuristicOnly = Boolean(req.body?.heuristicOnly);
    try {
      const settings = getSettings();
      const model =
        (typeof req.body?.model === 'string' && req.body.model.trim()) ||
        settings.translationModel ||
        'gemini-4-neon';
      const outline = useHeuristicOnly
        ? extractHeuristicOutline(doc)
        : await generateAiOutline(doc, model);
      const updated = saveDocumentOutline(doc.id, outline, { manual: false });
      res.json({ document: updated || doc, outline });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'AI 章節結構識別失敗。',
      });
    }
  });

  router.put('/api/documents/:id/outline', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const rawItems = Array.isArray(req.body?.outline) ? req.body.outline : null;
    if (!rawItems) {
      res.status(400).json({ error: '請提供有效的目錄陣列。' });
      return;
    }

    const paraById = new Map(doc.paragraphs.map((p) => [p.id, p]));
    const sanitized: OutlineItem[] = [];

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Record<string, unknown>;
      let para = typeof r.paragraphId === 'string' ? paraById.get(r.paragraphId) : undefined;
      if (!para && typeof r.paragraphIndex === 'number' && Number.isFinite(r.paragraphIndex)) {
        const idx = Math.max(0, Math.min(Math.round(r.paragraphIndex), Math.max(0, doc.paragraphs.length - 1)));
        para = doc.paragraphs[idx];
      }
      if (!para) continue;

      const title = String(r.title || '').replace(/\s+/g, ' ').trim();
      if (!title) continue;

      const rawLevel = typeof r.level === 'number' && Number.isFinite(r.level) ? Math.round(r.level) : 1;
      const level = Math.min(Math.max(rawLevel, 1), 4) as 1 | 2 | 3 | 4;
      const sourceTitle = typeof r.sourceTitle === 'string' ? r.sourceTitle.trim() || undefined : undefined;
      const summary = typeof r.summary === 'string' ? r.summary.trim() || undefined : undefined;
      const id =
        typeof r.id === 'string' && r.id.trim()
          ? r.id.trim()
          : `manual-ol-${uuidv4().slice(0, 8)}`;
      const source: OutlineItem['source'] =
        r.source === 'ai' || r.source === 'heuristic' || r.source === 'manual' ? r.source : 'manual';

      sanitized.push({
        id,
        paragraphId: para.id,
        paragraphIndex: para.index,
        title,
        sourceTitle,
        level,
        summary,
        source,
      });
    }

    sanitized.sort((a, b) => a.paragraphIndex - b.paragraphIndex);
    const updated = saveDocumentOutline(doc.id, sanitized, { manual: true });
    res.json({ document: updated || doc, outline: sanitized });
  });

  router.put('/api/documents/:id/progress', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const paragraphId = String(req.body?.paragraphId || '').trim();
    const paragraphIndex =
      typeof req.body?.paragraphIndex === 'number' && Number.isFinite(req.body.paragraphIndex)
        ? Math.max(0, Math.min(Math.round(req.body.paragraphIndex), Math.max(0, doc.paragraphs.length - 1)))
        : 0;
    const scrollRatio =
      typeof req.body?.scrollRatio === 'number' && Number.isFinite(req.body.scrollRatio)
        ? Math.max(0, Math.min(1, req.body.scrollRatio))
        : undefined;

    if (!paragraphId) {
      res.status(400).json({ error: '缺少 paragraphId。' });
      return;
    }

    const saved = saveReadingProgress(doc.id, {
      paragraphId,
      paragraphIndex,
      scrollRatio,
      updatedAt: new Date().toISOString(),
    });
    scheduleQuietCloudPush();
    res.json({ ok: true, readingProgress: saved });
  });

  router.delete('/api/documents/:id', (req, res) => {
    const ok = deleteDocument(req.params.id);
    if (!ok) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    res.json({ ok: true });
  });

  // Update document metadata or single paragraph (edit translation/source/bookmark)
  router.patch('/api/documents/:id', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const { title, authors, domain, sourceLang, folderId, tags } = req.body || {};
    if (typeof title === 'string' && title.trim()) {
      doc.title = title.trim();
      doc.citation = doc.title;
    }
    if (typeof authors === 'string') doc.authors = authors.trim();
    if (domain) doc.domain = domain;
    if (sourceLang) doc.sourceLang = sourceLang;
    if (Array.isArray(tags)) {
      const cleanTags = Array.from(
        new Set(tags.map((t: unknown) => String(t).replace(/^#+/, '').trim()).filter(Boolean)),
      );
      doc.tags = cleanTags;
      ensureTagsRegistered(cleanTags);
    }
    if (folderId === null || folderId === '') {
      delete doc.folderId;
    } else if (typeof folderId === 'string') {
      doc.folderId = folderId;
    }
    saveDocument(doc);
    res.json({ document: doc, tags: getTags() });
  });

  // --- Custom User Tags Library (Create, Star/Favorite, Rename, Recolor, Delete) ---
  router.get('/api/tags', (_req, res) => {
    res.json({ tags: getTags() });
  });

  router.post('/api/tags', (req, res) => {
    const name = String(req.body?.name || '').replace(/^#+/, '').trim();
    if (!name) {
      res.status(400).json({ error: '請輸入標籤名稱。' });
      return;
    }
    const tags = getTags();
    const duplicate = tags.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (duplicate) {
      res.json({ tag: duplicate, tags });
      return;
    }
    const tag: TagRecord = {
      id: `tag-${uuidv4().slice(0, 8)}`,
      name,
      starred: Boolean(req.body?.starred),
      color: typeof req.body?.color === 'string' && req.body.color.trim() ? req.body.color.trim() : 'gold',
      createdAt: new Date().toISOString(),
    };
    tags.push(tag);
    saveTags(tags);
    res.json({ tag, tags: getTags() });
  });

  router.patch('/api/tags/:id', (req, res) => {
    const tags = getTags();
    const target = tags.find((t) => t.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: '找不到此標籤。' });
      return;
    }
    const oldName = target.name;
    if (typeof req.body?.name === 'string') {
      const nextName = req.body.name.replace(/^#+/, '').trim();
      if (nextName && nextName !== oldName) {
        target.name = nextName;
        // Propagate renamed tag across all documents that carry it
        for (const summary of listDocuments()) {
          if (summary.tags?.includes(oldName)) {
            const full = getDocument(summary.id);
            if (full && Array.isArray(full.tags)) {
              full.tags = Array.from(
                new Set(full.tags.map((t) => (t === oldName ? nextName : t))),
              );
              saveDocument(full);
            }
          }
        }
      }
    }
    if (typeof req.body?.starred === 'boolean') {
      target.starred = req.body.starred;
    }
    if (typeof req.body?.color === 'string' && req.body.color.trim()) {
      target.color = req.body.color.trim();
    }
    saveTags(tags);
    res.json({ tag: target, tags: getTags() });
  });

  router.delete('/api/tags/:id', (req, res) => {
    const tags = getTags();
    const target = tags.find((t) => t.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: '找不到此標籤。' });
      return;
    }
    const next = tags.filter((t) => t.id !== req.params.id);
    saveTags(next);
    // Remove deleted tag from documents
    for (const summary of listDocuments()) {
      if (summary.tags?.includes(target.name)) {
        const full = getDocument(summary.id);
        if (full && Array.isArray(full.tags)) {
          full.tags = full.tags.filter((t) => t !== target.name);
          saveDocument(full);
        }
      }
    }
    res.json({ ok: true, tags: getTags() });
  });

  router.patch('/api/documents/:id/paragraphs/:pid', (req, res) => {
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
    const oldSource = para.source;
    const oldGlossMarkdown = para.glossMarkdown;
    const {
      source,
      translation,
      pageRange,
      kind,
      bookmarked,
      userNote,
      tags,
      glossMarkdown,
      syncCorpus,
      verifyGloss,
    } = req.body || {};

    if (typeof source === 'string') para.source = source;
    if (typeof translation === 'string') para.translation = translation;
    if (typeof pageRange === 'string') {
      const cleaned = pageRange.trim();
      para.pageRange = cleaned || undefined;
    } else if (pageRange === null) {
      delete para.pageRange;
    }
    if (
      typeof kind === 'string' &&
      ['heading', 'paragraph', 'blockquote', 'gloss', 'footnote', 'list'].includes(kind)
    ) {
      para.kind = kind as typeof para.kind;
    }
    if (typeof bookmarked === 'boolean') para.bookmarked = bookmarked;
    if (typeof glossMarkdown === 'string') {
      para.glossMarkdown = glossMarkdown.trim() || undefined;
      if (!para.glossMarkdown) {
        delete para.glossVerified;
        delete para.glossVerifiedAt;
      }
    } else if (glossMarkdown === null) {
      delete para.glossMarkdown;
      delete para.glossVerified;
      delete para.glossVerifiedAt;
    }
    if (typeof userNote === 'string') {
      para.userNote = userNote;
      para.userNoteUpdatedAt = new Date().toISOString();
    }
    if (Array.isArray(tags)) {
      para.tags = tags.map((t: unknown) => String(t).trim()).filter(Boolean);
    }
    saveDocument(doc);
    scheduleQuietCloudPush();

    // Full-site live sync: editing transcription or Leipzig gloss in Reader automatically
    // updates the Corpus, Morpheme Concordance, Lexicon Lookup, Grammar/Terminology KB & local gloss memory.
    let corpusSync: {
      syncedCount: number;
      updatedKeys: string[];
      removedStaleKeys: string[];
      totalEntries: number;
      syncedTermsCount: number;
      syncedTerms: string[];
    } | undefined;
    const shouldSyncCorpus =
      syncCorpus !== false &&
      (typeof glossMarkdown === 'string' || typeof source === 'string' || verifyGloss === true);
    if (shouldSyncCorpus) {
      try {
        corpusSync = syncParagraphGlossToCorpus({
          oldMarkdown: verifyGloss === true ? undefined : oldGlossMarkdown,
          newMarkdown: para.glossMarkdown,
          oldSource,
          newSource: para.source,
          sourceDoc: doc.title,
          status: 'verified',
          engine: verifyGloss === true ? 'reader-verified' : 'reader-manual-edit',
          includeUnchangedCompounds: verifyGloss === true,
        });
        if (corpusSync.syncedCount > 0 && para.glossMarkdown) {
          para.glossVerified = true;
          para.glossVerifiedAt = new Date().toISOString();
          saveDocument(doc);
        }
        if (
          corpusSync.syncedCount > 0 ||
          corpusSync.removedStaleKeys.length > 0 ||
          corpusSync.syncedTermsCount > 0
        ) {
          notifyDataChanged('all');
          scheduleQuietCloudPush();
        }
      } catch (err) {
        console.warn('[Reader->Corpus Sync] non-fatal sync warning:', err);
      }
    }

    res.json({ paragraph: para, corpusSync });
  });

  router.delete('/api/documents/:id/paragraphs/:pid', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const idx = doc.paragraphs.findIndex((p) => p.id === req.params.pid);
    if (idx === -1) {
      res.status(404).json({ error: '找不到此段落。' });
      return;
    }
    const [removed] = doc.paragraphs.splice(idx, 1);
    // Re-index remaining paragraphs cleanly (0..N-1)
    const indexById = new Map<string, number>();
    doc.paragraphs.forEach((p, i) => {
      p.index = i;
      indexById.set(p.id, i);
    });

    // Keep outline references synchronized after deletion
    if (Array.isArray(doc.outline) && doc.outline.length > 0) {
      doc.outline = doc.outline
        .filter((item) => item.paragraphId !== removed.id)
        .map((item) => {
          const nextIdx = indexById.get(item.paragraphId);
          return typeof nextIdx === 'number' ? { ...item, paragraphIndex: nextIdx } : item;
        });
    }

    if (doc.readingProgress) {
      if (doc.readingProgress.paragraphId === removed.id) {
        const fallback = doc.paragraphs[Math.min(idx, doc.paragraphs.length - 1)];
        if (fallback) {
          doc.readingProgress = {
            ...doc.readingProgress,
            paragraphId: fallback.id,
            paragraphIndex: fallback.index,
            updatedAt: new Date().toISOString(),
          };
        } else {
          delete doc.readingProgress;
        }
      } else {
        const nextIdx = indexById.get(doc.readingProgress.paragraphId);
        if (typeof nextIdx === 'number') {
          doc.readingProgress = {
            ...doc.readingProgress,
            paragraphIndex: nextIdx,
          };
        }
      }
    }

    saveDocument(doc);

    // Clean up any orphaned Gemini notes tied to the deleted paragraph
    try {
      const notesMap = getNotes(doc.id);
      if (notesMap[removed.id]) {
        delete notesMap[removed.id];
        saveNotes(doc.id, notesMap);
      }
    } catch (err) {
      console.warn('[Paragraph Delete] non-fatal notes cleanup warning:', err);
    }

    notifyDataChanged('all');
    scheduleQuietCloudPush();

    res.json({
      ok: true,
      deletedId: removed.id,
      remainingCount: doc.paragraphs.length,
      paragraphs: doc.paragraphs,
      outline: doc.outline,
      readingProgress: doc.readingProgress,
    });
  });

  // --- Document Phonetic Transcription ↔ HMST Tibetan Wylie Glossary ---
  router.post('/api/documents/:id/phonetic-glossary/extract', async (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    try {
      const useAi = Boolean(req.body?.useAi);
      const merge = req.body?.merge !== false;
      const model = String(req.body?.model || 'gemini-4-hydrogen');

      const extracted = useAi
        ? await extractPhoneticGlossaryWithAi(doc, model)
        : extractPhoneticGlossaryHeuristic(doc);

      let nextEntries = extracted;
      if (merge && Array.isArray(doc.phoneticGlossary) && doc.phoneticGlossary.length > 0) {
        const mergedMap = new Map<string, (typeof extracted)[number]>();
        for (const existing of doc.phoneticGlossary) {
          mergedMap.set(existing.phonetic.toLowerCase(), existing);
        }
        for (const item of extracted) {
          const key = item.phonetic.toLowerCase();
          if (!mergedMap.has(key)) {
            mergedMap.set(key, item);
          }
        }
        nextEntries = Array.from(mergedMap.values()).toSorted((a, b) =>
          a.phonetic.localeCompare(b.phonetic, 'en', { sensitivity: 'base' }),
        );
      }

      doc.phoneticGlossary = nextEntries;
      saveDocument(doc);
      notifyDataChanged('documents', doc.id);
      scheduleQuietCloudPush();

      res.json({
        document: doc,
        extractedCount: extracted.length,
        totalCount: nextEntries.length,
        mode: useAi ? 'ai' : 'heuristic',
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : '附錄音寫對照表萃取失敗。',
      });
    }
  });

  router.put('/api/documents/:id/phonetic-glossary', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const rawEntries = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const cleaned = rawEntries
      .map((item: Record<string, unknown>) => {
        const phonetic = String(item?.phonetic || '').trim();
        const wylieRaw = normalizeHmstWylieRaw(String(item?.wylie || ''));
        if (!phonetic || !wylieRaw) return null;
        const cat =
          item?.category === 'proper_noun' || item?.category === 'title' || item?.category === 'term'
            ? item.category
            : inferHmstCategory(wylieRaw, phonetic);
        const formatted = formatWylieHmst(wylieRaw, cat);
        return {
          id: String(item?.id || uuidv4().slice(0, 10)),
          phonetic,
          wylie: formatted.plain,
          category: cat,
          note: typeof item?.note === 'string' && item.note.trim() ? item.note.trim() : undefined,
          sourcePage:
            typeof item?.sourcePage === 'string' && item.sourcePage.trim()
              ? item.sourcePage.trim()
              : undefined,
        };
      })
      .filter(Boolean);

    doc.phoneticGlossary = cleaned;
    saveDocument(doc);
    notifyDataChanged('documents', doc.id);
    scheduleQuietCloudPush();
    res.json({ document: doc, totalCount: cleaned.length });
  });

  router.post('/api/documents/:id/phonetic-glossary/apply', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const result = applyPhoneticGlossaryToDocument(doc);
    if (result.annotatedParagraphs > 0) {
      saveDocument(doc);
      notifyDataChanged('documents', doc.id);
      scheduleQuietCloudPush();
    }
    res.json({
      document: doc,
      annotatedParagraphs: result.annotatedParagraphs,
      annotatedMatches: result.annotatedMatches,
    });
  });

  // --- Import 1: Existing Bilingual Markdown ---
  router.post('/api/import/markdown', async (req, res) => {
    const {
      markdown,
      title,
      authors,
      sourceLang = 'mixed',
      domain = 'buddhist_philology',
      folderId,
      autoHmst = true,
    } = req.body || {};

    if (!markdown || typeof markdown !== 'string' || !markdown.trim()) {
      res.status(400).json({ error: '請提供 Markdown 內容。' });
      return;
    }

    const parsed = parseBilingualMarkdown(markdown);
    if (parsed.paragraphs.length === 0) {
      res.status(400).json({ error: '未能解析出有效段落。' });
      return;
    }

    let finalTitle = (title && title.trim()) || parsed.title || '未命名雙語文獻';
    let finalAuthors = (authors && authors.trim()) || parsed.authors;
    let citation: string | undefined;

    if (autoHmst && (!title || !title.trim()) && resolveApiKey()) {
      try {
        const hmst = await generateHmstCitation({
          rawText: markdown.slice(0, 3800),
          fallbackTitle: finalTitle,
          authors: finalAuthors,
        });
        finalTitle = hmst.hmstTitle;
        citation = hmst.hmstTitle;
        if (hmst.authors) finalAuthors = hmst.authors;
      } catch {
        // keep fallback title cleanly
      }
    }

    const now = new Date().toISOString();
    const doc: DocumentRecord = {
      id: `doc-${uuidv4().slice(0, 10)}`,
      title: finalTitle,
      authors: finalAuthors,
      citation,
      sourceLang,
      domain: domain as DomainFocus,
      folderId: typeof folderId === 'string' && folderId.trim() ? folderId.trim() : undefined,
      createdAt: now,
      updatedAt: now,
      originType: 'markdown',
      paragraphs: parsed.paragraphs,
    };

    saveDocument(doc);
    saveNotes(doc.id, {});
    res.json({ document: doc });
  });

  // Preview bilingual Markdown parsing without saving
  router.post('/api/import/markdown/preview', (req, res) => {
    const { markdown } = req.body || {};
    if (!markdown || typeof markdown !== 'string') {
      res.status(400).json({ error: '請提供 Markdown 內容。' });
      return;
    }
    const parsed = parseBilingualMarkdown(markdown);
    res.json({
      title: parsed.title,
      authors: parsed.authors,
      totalParagraphs: parsed.paragraphs.length,
      preview: parsed.paragraphs.slice(0, 6),
    });
  });

  // --- Import 2: Upload PDF (register + inspect pages) ---
  router.post('/api/import/pdf/upload', ctx.upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: '請上傳 PDF 檔案。' });
        return;
      }

      const info = await inspectPdfBuffer(req.file.buffer);
      const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      const cleanFilename = originalName.replace(/\.pdf$/i, '');
      const explicitTitle = req.body?.title ? String(req.body.title).trim() : '';
      let title = explicitTitle || info.title || cleanFilename;
      let authors = (req.body?.authors && String(req.body.authors).trim()) || info.author || '';
      let citation: string | undefined;
      const autoHmst = req.body?.autoHmst !== 'false';
      const domain = (req.body?.domain || 'buddhist_philology') as DomainFocus;
      const sourceLang = String(req.body?.sourceLang || 'mixed');
      const folderId = req.body?.folderId ? String(req.body.folderId).trim() : undefined;
      const pagesPerBatch = Math.max(1, Math.min(20, Number(req.body?.pagesPerBatch) || 5));

      if (autoHmst && !explicitTitle && resolveApiKey()) {
        try {
          const page1 = await slicePdfToBase64(req.file.buffer, 1, 1);
          const hmst = await generateHmstCitation({
            pdfFirstPageBase64: page1.base64,
            fallbackTitle: title,
            authors,
          });
          title = hmst.hmstTitle;
          citation = hmst.hmstTitle;
          if (hmst.authors) authors = hmst.authors;
        } catch {
          // fallback gracefully
        }
      }

      const now = new Date().toISOString();
      const docId = `pdf-${uuidv4().slice(0, 10)}`;

      savePdfBuffer(docId, req.file.buffer);

      const doc: DocumentRecord = {
        id: docId,
        title,
        authors: authors || undefined,
        citation,
        sourceLang,
        domain,
        folderId: folderId || undefined,
        createdAt: now,
        updatedAt: now,
        originType: 'pdf',
        pdfInfo: {
          filename: originalName,
          totalPages: info.totalPages,
          translatedUntilPage: 0,
          pagesPerBatch,
        },
        paragraphs: [],
      };

      saveDocument(doc);
      saveNotes(doc.id, {});

      res.json({ document: doc });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? `PDF 解析失敗：${err.message}` : 'PDF 解析失敗。',
      });
    }
  });

  // Translate next (or specified) page batch of a PDF document via SSE
  router.post('/api/documents/:id/translate-pdf-batch', async (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc || !doc.pdfInfo) {
      res.status(404).json({ error: '找不到對應的 PDF 文獻。' });
      return;
    }

    const pdfPath = getPdfPath(doc.id);
    if (!pdfPath) {
      res.status(404).json({ error: '原始 PDF 檔案不存在。' });
      return;
    }

    const settings = getSettings();
    const model = String(req.body?.model || settings.translationModel || 'gemini-4-hydrogen');
    const pagesPerBatch = Number(req.body?.pagesPerBatch) || doc.pdfInfo.pagesPerBatch || 5;
    const startPage =
      Number(req.body?.startPage) || Math.min(doc.pdfInfo.translatedUntilPage + 1, doc.pdfInfo.totalPages);
    const endPage = Number(req.body?.endPage) || Math.min(startPage + pagesPerBatch - 1, doc.pdfInfo.totalPages);

    initSse(res);

    try {
      const buffer = fs.readFileSync(pdfPath);
      const sliced = await slicePdfToBase64(buffer, startPage, endPage);
      const pageRangeLabel =
        sliced.actualStart === sliced.actualEnd
          ? `第 ${sliced.actualStart} 頁`
          : `第 ${sliced.actualStart}–${sliced.actualEnd} 頁`;

      sendSse(res, 'status', {
        message: `正在透過 ${model} 解析並翻譯 ${pageRangeLabel}（共 ${sliced.totalPages} 頁）…`,
        startPage: sliced.actualStart,
        endPage: sliced.actualEnd,
      });

      const lastPara = doc.paragraphs[doc.paragraphs.length - 1];
      const previousContextHint = lastPara
        ? `原文：${lastPara.source}\n譯文：${lastPara.translation}`
        : undefined;

      const { fullText } = await streamTranslatePdfBatch({
        pdfBase64: sliced.base64,
        pageRangeLabel,
        startPage: sliced.actualStart,
        endPage: sliced.actualEnd,
        domain: doc.domain,
        model,
        previousContextHint,
        phoneticGlossary: doc.phoneticGlossary,
        callbacks: {
          onTextDelta: (delta) => {
            sendSse(res, 'delta', { text: delta });
          },
        },
      });

      const newParagraphs = parseGeminiPairOutput(fullText, doc.paragraphs.length, pageRangeLabel);
      doc.paragraphs.push(...newParagraphs);
      doc.pdfInfo.translatedUntilPage = Math.max(doc.pdfInfo.translatedUntilPage, sliced.actualEnd);
      doc.pdfInfo.pagesPerBatch = pagesPerBatch;
      saveDocument(doc);

      sendSse(res, 'done', {
        document: doc,
        addedCount: newParagraphs.length,
        pageRangeLabel,
      });
    } catch (err) {
      sendSse(res, 'error', {
        error: err instanceof Error ? err.message : 'PDF 雙語翻譯過程發生錯誤。',
      });
    } finally {
      res.end();
    }
  });

  // --- Import 3: Raw Foreign Text / Markdown -> Chunked Bilingual Translation ---
  router.post('/api/import/text', async (req, res) => {
    const {
      text,
      title = '',
      authors = '',
      sourceLang = 'en',
      domain = 'buddhist_philology',
      folderId,
      maxCharsPerSection = 4200,
      autoHmst = true,
    } = req.body || {};

    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: '請貼上外語原文內容。' });
      return;
    }

    const sections = splitTextIntoSections(text, Number(maxCharsPerSection) || 4200);
    if (sections.length === 0) {
      res.status(400).json({ error: '無法切分有效段落。' });
      return;
    }

    let finalTitle = String(title || '').trim() || '未命名論文草稿';
    let finalAuthors = String(authors || '').trim() || undefined;
    let citation: string | undefined;

    if (autoHmst && !String(title || '').trim() && resolveApiKey()) {
      try {
        const hmst = await generateHmstCitation({
          rawText: text.slice(0, 3800),
          fallbackTitle: finalTitle,
          authors: finalAuthors,
        });
        finalTitle = hmst.hmstTitle;
        citation = hmst.hmstTitle;
        if (hmst.authors) finalAuthors = hmst.authors;
      } catch {
        // keep fallback
      }
    }

    const now = new Date().toISOString();
    const doc: DocumentRecord = {
      id: `txt-${uuidv4().slice(0, 10)}`,
      title: finalTitle,
      authors: finalAuthors,
      citation,
      sourceLang,
      domain: domain as DomainFocus,
      folderId: typeof folderId === 'string' && folderId.trim() ? folderId.trim() : undefined,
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
    res.json({ document: doc });
  });

  // --- Import 4: Fetch Blog / Web Article URL -> Chunked Bilingual Translation ---
  router.post('/api/import/url', async (req, res) => {
    try {
      const rawUrl = requireString(req.body, 'url', {
        maxLength: 2048,
        message: '請輸入有效的 http:// 或 https:// 文章網址。',
      });
      if (!/^https?:\/\//i.test(rawUrl)) {
        res.status(400).json({ error: '請輸入有效的 http:// 或 https:// 文章網址。' });
        return;
      }

      const fetched = await safeFetchExternalHtml(rawUrl, {
        maxRedirects: 5,
        timeoutMs: 15_000,
        maxBytes: 5 * 1024 * 1024,
      });

      if (fetched.status < 200 || fetched.status >= 300) {
        res.status(400).json({ error: `無法抓取該網頁（HTTP ${fetched.status}）。` });
        return;
      }

      const html = fetched.text;
      const extracted = extractArticleFromHtml(html);
      if (!extracted.text || extracted.text.length < 40) {
        res.status(400).json({ error: '未能從該網址解析出正文，建議複製文章內容改用「外語文本翻譯」貼上。' });
        return;
      }

      const domain = (optionalString(req.body, 'domain', { maxLength: 64 }) || 'buddhist_philology') as DomainFocus;
      const customTitle = optionalString(req.body, 'title', { maxLength: 300 }) || '';
      const autoHmst = req.body?.autoHmst !== false;
      const reqFolderId = optionalString(req.body, 'folderId', { maxLength: 128 });
      const folderId = reqFolderId
        ? reqFolderId
        : rawUrl.includes('sudharmablog.wordpress.com') || rawUrl.includes('philologia-tibetica.blogspot.com')
          ? ADVISOR_BLOGS_FOLDER_ID
          : undefined;

      const sections = splitTextIntoSections(extracted.text, 4200);
      const now = new Date().toISOString();
      const host = new URL(rawUrl).hostname.replace(/^www\./, '');

      let finalTitle = customTitle || extracted.title || host;
      let finalAuthors: string | undefined = host;
      let citation: string | undefined;

      if (autoHmst && !customTitle && resolveApiKey()) {
        try {
          const hmst = await generateHmstCitation({
            rawText: extracted.text.slice(0, 3500),
            fallbackTitle: finalTitle,
            sourceUrl: rawUrl,
          });
          finalTitle = hmst.hmstTitle;
          citation = hmst.hmstTitle;
          if (hmst.authors) finalAuthors = hmst.authors;
        } catch {
          // keep fallback
        }
      }

      const doc: DocumentRecord = {
        id: `web-${uuidv4().slice(0, 10)}`,
        title: finalTitle,
        authors: finalAuthors,
        citation,
        sourceLang: 'mixed',
        domain,
        folderId,
        sourceUrl: rawUrl,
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
      res.json({ document: doc });
    } catch (err) {
      if (respondValidationError(res, err)) return;
      const msg = err instanceof Error ? err.message : '';
      const isClientUrlError = /禁止存取|僅允許|無效|網址格式|不允許|不含帳號/.test(msg);
      res.status(isClientUrlError ? 400 : 500).json({
        error: msg ? `網址抓取失敗：${msg}` : '網址抓取失敗。',
      });
    }
  });

  router.post('/api/documents/:id/translate-text-batch', async (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc || !doc.textQueue || doc.textQueue.remainingSections.length === 0) {
      res.status(400).json({ error: '此文獻已全部翻譯完成或無待翻譯章節。' });
      return;
    }

    const settings = getSettings();
    const model = String(req.body?.model || settings.translationModel || 'gemini-4-hydrogen');
    const nextSection = doc.textQueue.remainingSections[0];
    const sectionIdx = doc.textQueue.translatedSections;
    const totalSections = doc.textQueue.totalSections;

    initSse(res);

    try {
      sendSse(res, 'status', {
        message: `正在翻譯第 ${sectionIdx + 1} / ${totalSections} 節…`,
      });

      const lastPara = doc.paragraphs[doc.paragraphs.length - 1];
      const previousContextHint = lastPara
        ? `原文：${lastPara.source}\n譯文：${lastPara.translation}`
        : undefined;

      const { fullText } = await streamTranslateTextSection({
        sectionText: nextSection,
        sectionIndex: sectionIdx,
        totalSections,
        domain: doc.domain,
        model,
        previousContextHint,
        phoneticGlossary: doc.phoneticGlossary,
        callbacks: {
          onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
        },
      });

      const newParagraphs = parseGeminiPairOutput(
        fullText,
        doc.paragraphs.length,
        `第 ${sectionIdx + 1} 節`,
      );
      doc.paragraphs.push(...newParagraphs);
      doc.textQueue.remainingSections = doc.textQueue.remainingSections.slice(1);
      doc.textQueue.translatedSections += 1;
      saveDocument(doc);

      sendSse(res, 'done', {
        document: doc,
        addedCount: newParagraphs.length,
        remainingSections: doc.textQueue.remainingSections.length,
      });
    } catch (err) {
      sendSse(res, 'error', {
        error: err instanceof Error ? err.message : '章節翻譯發生錯誤。',
      });
    } finally {
      res.end();
    }
  });

  // --- Import 5: Word Document (.docx / .doc) ---
  router.post('/api/import/word', ctx.upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: '請選擇或拖拽 Word 檔案（.docx / .doc）。' });
        return;
      }

      const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      const cleanFilename = originalName.replace(/\.(docx|doc)$/i, '');
      const { markdown, isLikelyBilingual } = await extractWordToAcademicMarkdown(
        req.file.buffer,
        originalName,
      );

      const mode = String(req.body?.mode || 'auto'); // 'auto' | 'bilingual' | 'translate'
      const treatAsBilingual = mode === 'bilingual' || (mode === 'auto' && isLikelyBilingual);

      const explicitTitle = req.body?.title ? String(req.body.title).trim() : '';
      const autoHmst = req.body?.autoHmst !== 'false';
      const domain = (req.body?.domain || 'buddhist_philology') as DomainFocus;
      const folderId = req.body?.folderId ? String(req.body.folderId).trim() : undefined;

      let finalTitle = explicitTitle || cleanFilename;
      let finalAuthors: string | undefined =
        req.body?.authors ? String(req.body.authors).trim() || undefined : undefined;
      let citation: string | undefined;

      if (autoHmst && !explicitTitle && resolveApiKey()) {
        try {
          const hmst = await generateHmstCitation({
            rawText: markdown.slice(0, 3800),
            fallbackTitle: finalTitle,
            authors: finalAuthors,
          });
          finalTitle = hmst.hmstTitle;
          citation = hmst.hmstTitle;
          if (hmst.authors) finalAuthors = hmst.authors;
        } catch {
          // keep fallback title cleanly
        }
      }

      const now = new Date().toISOString();
      const docId = `word-${uuidv4().slice(0, 10)}`;

      if (treatAsBilingual) {
        const parsed = parseBilingualMarkdown(markdown);
        if (parsed.paragraphs.length === 0) {
          res.status(400).json({ error: '未能從 Word 檔案解析出有效段落。' });
          return;
        }
        const doc: DocumentRecord = {
          id: docId,
          title: finalTitle,
          authors: finalAuthors || parsed.authors,
          citation,
          sourceLang: 'mixed',
          domain,
          folderId: folderId || undefined,
          createdAt: now,
          updatedAt: now,
          originType: 'markdown',
          paragraphs: parsed.paragraphs,
        };
        saveDocument(doc);
        saveNotes(doc.id, {});
        res.json({ document: doc, needsTranslation: false, detectedBilingual: true });
        return;
      }

      const sections = splitTextIntoSections(markdown, 4200);
      if (sections.length === 0) {
        res.status(400).json({ error: '未能從 Word 檔案切分有效章節。' });
        return;
      }
      const doc: DocumentRecord = {
        id: docId,
        title: finalTitle,
        authors: finalAuthors,
        citation,
        sourceLang: 'mixed',
        domain,
        folderId: folderId || undefined,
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
      res.json({ document: doc, needsTranslation: true, detectedBilingual: false });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Word 文檔匯入失敗。',
      });
    }
  });

  // --- Gemini Paragraph Tutor (Streaming SSE) ---
  router.post('/api/documents/:id/paragraphs/:pid/ask', async (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }

    const paraIdx = doc.paragraphs.findIndex((p) => p.id === req.params.pid);
    if (paraIdx === -1) {
      res.status(404).json({ error: '找不到此段落。' });
      return;
    }

    const para = doc.paragraphs[paraIdx];
    const settings = getSettings();
    const {
      question,
      mode = 'quick',
      model = settings.defaultModel || 'gemini-4-neon',
      thinkingLevel = settings.defaultThinkingLevel || 'medium',
      useGoogleSearch = false,
      selectedText = '',
      resetThread = false,
    } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ error: '請輸入提問內容。' });
      return;
    }

    const notesMap = getNotes(doc.id);
    const existingThread = notesMap[para.id] || {
      paragraphId: para.id,
      messages: [],
    };

    // Only chain previous_interaction_id when continuing the same thread & not resetting
    const previousInteractionId = resetThread ? undefined : existingThread.lastInteractionId;

    const userMsg: NoteMessage = {
      id: `msg-${uuidv4().slice(0, 10)}`,
      role: 'user',
      content: question.trim(),
      mode: mode as TutorMode,
      selectedText: selectedText ? String(selectedText).trim() : undefined,
      createdAt: new Date().toISOString(),
    };

    initSse(res);

    try {
      const result = await streamParagraphTutor({
        mode: mode as TutorMode,
        domain: doc.domain,
        model: String(model),
        thinkingLevel,
        useGoogleSearch: Boolean(useGoogleSearch),
        paperTitle: doc.title,
        paragraphIndex: paraIdx,
        paragraphSource: para.source,
        paragraphTranslation: para.translation,
        prevParagraph: paraIdx > 0 ? doc.paragraphs[paraIdx - 1] : undefined,
        nextParagraph: paraIdx < doc.paragraphs.length - 1 ? doc.paragraphs[paraIdx + 1] : undefined,
        selectedText: userMsg.selectedText,
        userQuestion: userMsg.content,
        previousInteractionId,
        callbacks: {
          onTextDelta: (delta) => sendSse(res, 'delta', { text: delta }),
          onThoughtDelta: (thought) => sendSse(res, 'thought', { text: thought }),
          onCitations: (citations) => sendSse(res, 'citations', { citations }),
        },
      });

      const assistantMsg: NoteMessage = {
        id: `msg-${uuidv4().slice(0, 10)}`,
        role: 'assistant',
        content: result.fullText,
        mode: mode as TutorMode,
        model: String(model),
        thoughtSummary: result.thoughtSummary || undefined,
        citations: result.citations.length > 0 ? result.citations : undefined,
        interactionId: result.interactionId,
        createdAt: new Date().toISOString(),
      };

      const updatedThread = {
        paragraphId: para.id,
        lastInteractionId: result.interactionId || existingThread.lastInteractionId,
        messages: [...existingThread.messages, userMsg, assistantMsg],
      };

      notesMap[para.id] = updatedThread;
      saveNotes(doc.id, notesMap);

      sendSse(res, 'done', {
        thread: updatedThread,
        assistantMessage: assistantMsg,
      });
    } catch (err) {
      sendSse(res, 'error', {
        error: err instanceof Error ? err.message : 'Gemini 回答時發生錯誤。',
      });
    } finally {
      res.end();
    }
  });

  // Clear or delete a paragraph's Q&A thread
  router.delete('/api/documents/:id/paragraphs/:pid/notes', (req, res) => {
    const notesMap = getNotes(req.params.id);
    delete notesMap[req.params.pid];
    saveNotes(req.params.id, notesMap);
    res.json({ ok: true });
  });

  // Delete a single Q&A message pair or message
  router.delete('/api/documents/:id/paragraphs/:pid/notes/:msgId', (req, res) => {
    const notesMap = getNotes(req.params.id);
    const thread = notesMap[req.params.pid];
    if (!thread) {
      res.status(404).json({ error: '找不到筆記。' });
      return;
    }
    thread.messages = thread.messages.filter((m) => m.id !== req.params.msgId);
    if (thread.messages.length === 0) {
      delete notesMap[req.params.pid];
    } else {
      notesMap[req.params.pid] = thread;
    }
    saveNotes(req.params.id, notesMap);
    res.json({ thread: notesMap[req.params.pid] || null });
  });

  // --- Export Markdown (Clean Bilingual or Obsidian Annotated Notes) ---
  router.get('/api/documents/:id/export', (req, res) => {
    const doc = getDocument(req.params.id);
    if (!doc) {
      res.status(404).json({ error: '找不到此文獻。' });
      return;
    }
    const type = String(req.query.type || 'bilingual');
    const notes = getNotes(doc.id);
    const content =
      type === 'obsidian'
        ? exportObsidianNotesMarkdown(doc, notes)
        : exportBilingualMarkdown(doc);

    const safeTitle = doc.title
      .replace(/[/\\?%*:|"<>]/g, '-')
      .replace(/\s+/g, '_')
      .slice(0, 60);
    const suffix = type === 'obsidian' ? '_Obsidian筆記' : '_雙語對照';
    const filename = encodeURIComponent(`${safeTitle}${suffix}.md`);

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${filename}`);
    res.send(content);
  });
  return router;
}
