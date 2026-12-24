import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { exportObsidianNotesMarkdown } from './bilingualParser.js';
import {
  isOpenAiCompatActive,
  streamLocalOllamaChat,
  streamOpenAiCompatChat,
} from './openaiCompatService.js';
import {
  getDocument,
  getNotes,
  getSettings,
  getStandaloneNotes,
  listDocuments,
  resolveApiKey,
  saveDocument,
  saveSettings,
} from './storage.js';
import { getStyleGuidePromptBlock } from './styleGuideService.js';
import {
  countNormalizedOccurrences,
  findNormalizedMatchOffset,
  normalizeForSearch,
  tokenizeSearchQuery,
} from './searchNormalize.js';
import { sanitizeThinkingLevelForModel } from './thinkingRouter.js';
import type { CitationItem, DocumentRecord, KbSourceRef } from './types.js';
import { recordUsage } from './usageService.js';

function getClient(): GoogleGenAI {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error(
      '尚未設定 Gemini API Key。請點擊右上角「設定」填入您的 Gemini API Key。',
    );
  }
  return new GoogleGenAI({ apiKey });
}

const MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Deterministic HMST formatting for Prof. Dorji Wangchuk's blog posts.
 * Example: Dorji Wangchuk, “Post Title,” Sudharma Blog, November 3, 2026.
 */
export function formatDwBlogHmstTitle(
  postTitle: string,
  sourceName: string,
  publishedAt?: string,
): string {
  const cleanTitle = postTitle.replace(/\s+/g, ' ').replace(/[“”"]/g, "'").trim();
  let datePart = '';
  if (publishedAt) {
    const d = new Date(publishedAt);
    if (!Number.isNaN(d.getTime())) {
      datePart = `, ${MONTHS_EN[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
    }
  }
  return `Dorji Wangchuk, “${cleanTitle},” ${sourceName}${datePart}.`;
}

/**
 * Uses Gemini to automatically format an academic citation title strictly following
 * Dorji Wangchuk's Hamburg Manual of Style for Tibetology (HMST).
 */
export async function generateHmstCitation(params: {
  rawText?: string;
  pdfFirstPageBase64?: string;
  fallbackTitle?: string;
  authors?: string;
  sourceUrl?: string;
}): Promise<{ hmstTitle: string; authors?: string }> {
  const ai = getClient();

  const systemInstruction = `你是藏學、佛教學與語文學文獻書目專家，嚴格遵循 Dorji Wangchuk 教授所著的《Hamburg Manual of Style for Tibetology (HMST)》引著格式。

## HMST 典型格式範例
1. 專著／手冊／單行本：
   Dorji Wangchuk, Hamburg Manual of Style for Tibetology (HMST), version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).
   Leonard W. J. van der Kuijp, Contributions to the Development of Tibetan Buddhist Epistemology (Wiesbaden: Franz Steiner Verlag, 1983).
2. 期刊論文：
   Author Name, “Article Title,” Journal Name Volume, no. Issue (Year): pp–pp.
3. 論文集章節：
   Author Name, “Chapter Title,” in Volume Title, ed. Editor Name (Place: Publisher, Year), pp–pp.
4. 博客文章／線上文獻：
   Dorji Wangchuk, “Post Title,” Sudharma Blog, November 3, 2026.

## 嚴格規則
- 僅根據提供的文本／PDF 首頁／網址中的真實書目資訊生成單行純文字 HMST 引著（**不要**加 Markdown 星號 \`*\`，以利作為乾淨的文獻標題顯示）。
- 嚴禁捏造原文中未出現的出版地、出版社、年份或頁碼！若部分書目資訊缺失，請優雅省略該欄位並盡量保留已知的作者、標題、版本/期刊與年份。
- 保留梵文 IAST（ā ī ū ṛ ṃ ḥ ś ṣ ṇ ṭ ḍ ñ ṅ）與藏文威利轉寫大小寫規範。
- 請只輸出一個 JSON 物件，不要加其他解釋文字：
{"hmstTitle": "...", "authors": "..."}${getStyleGuidePromptBlock('citationAndTitle')}`;

  const hintLines: string[] = [];
  if (params.fallbackTitle) hintLines.push(`檔名／暫定標題：${params.fallbackTitle}`);
  if (params.authors) hintLines.push(`已知作者：${params.authors}`);
  if (params.sourceUrl) hintLines.push(`來源網址：${params.sourceUrl}`);
  if (params.rawText) hintLines.push(`文本開頭節錄：\n${params.rawText.slice(0, 3800)}`);

  const promptText = `請從以下學術材料提取書目資訊，並生成一條精準的 HMST 引著標題（JSON 格式）：\n\n${hintLines.join('\n\n')}`;

  const input = params.pdfFirstPageBase64
    ? [
        {
          type: 'document' as const,
          data: params.pdfFirstPageBase64,
          mime_type: 'application/pdf' as const,
        },
        { type: 'text' as const, text: promptText },
      ]
    : promptText;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-neon',
    system_instruction: systemInstruction,
    input,
    generation_config: {
      thinking_level: 'low',
    },
  });

  recordUsage({
    feature: 'hmst_citation',
    model: 'gemini-4-neon',
    usage: interaction.usage,
    label: params.fallbackTitle || 'HMST 引著整理',
  });

  const text = (interaction.output_text || '').trim();
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { hmstTitle?: string; authors?: string };
      if (parsed.hmstTitle && parsed.hmstTitle.trim()) {
        return {
          hmstTitle: parsed.hmstTitle.replace(/\*/g, '').replace(/\s+/g, ' ').trim(),
          authors: parsed.authors?.trim() || params.authors,
        };
      }
    } catch {
      // fall through
    }
  }

  return {
    hmstTitle: text.replace(/```json|```|\*/g, '').replace(/\s+/g, ' ').trim() || params.fallbackTitle || 'Untitled Document',
    authors: params.authors,
  };
}

export interface LibrarySearchHit {
  docId: string;
  docTitle: string;
  folderId?: string;
  paragraphId: string;
  paragraphIndex: number;
  matchIn: 'source' | 'translation' | 'note' | 'user_note' | 'standalone_note' | 'title';
  snippet: string;
  score: number;
}

function buildSnippet(text: string, terms: string[], maxLen = 220): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const firstPos = findNormalizedMatchOffset(clean, terms);
  if (firstPos === -1) return `${clean.slice(0, maxLen)}…`;
  const start = Math.max(0, firstPos - 60);
  const end = Math.min(clean.length, start + maxLen);
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`;
}

function tokenizeQuery(query: string): string[] {
  return tokenizeSearchQuery(query);
}

/**
 * Fast multi-document search across all source paragraphs, Traditional Chinese translations,
 * and saved Gemini study notes (diacritic-insensitive + Traditional/Simplified unified;
 * supports Sanskrit IAST, Tibetan, Tangut, CJK, Latin).
 */
export function searchKnowledgeBase(
  query: string,
  docIds?: string[],
  limit = 60,
): LibrarySearchHit[] {
  const q = query.trim();
  if (!q) return [];
  const terms = tokenizeQuery(q);
  const qNorm = normalizeForSearch(q);

  const summaries = listDocuments();
  const targetSummaries =
    docIds && docIds.length > 0
      ? summaries.filter((d) => docIds.includes(d.id))
      : summaries;

  const hits: LibrarySearchHit[] = [];

  for (const summary of targetSummaries) {
    const doc = getDocument(summary.id);
    if (!doc) continue;
    const notes = getNotes(doc.id);

    for (const para of doc.paragraphs) {
      const srcNorm = normalizeForSearch(para.source);
      const zhNorm = normalizeForSearch(para.translation);

      let srcScore = 0;
      let zhScore = 0;

      if (qNorm && srcNorm.includes(qNorm)) srcScore += 10;
      if (qNorm && zhNorm.includes(qNorm)) zhScore += 10;

      for (const term of terms) {
        if (term.length < 2 && terms.length > 1) continue;
        if (srcNorm.includes(term)) srcScore += 3;
        if (zhNorm.includes(term)) zhScore += 3;
      }

      if (srcScore > 0 || zhScore > 0) {
        const matchIn = srcScore >= zhScore ? 'source' : 'translation';
        const snippetBase = matchIn === 'source' ? para.source : para.translation;
        hits.push({
          docId: doc.id,
          docTitle: doc.title,
          folderId: doc.folderId,
          paragraphId: para.id,
          paragraphIndex: para.index,
          matchIn,
          snippet: buildSnippet(snippetBase, terms),
          score: Math.max(srcScore, zhScore) + (srcScore > 0 && zhScore > 0 ? 2 : 0),
        });
      }

      // Personal handwritten study notes & tags on this paragraph (high priority!)
      if (para.userNote?.trim() || (para.tags && para.tags.length > 0)) {
        const userNoteText = [
          para.userNote || '',
          para.tags && para.tags.length > 0 ? para.tags.map((t) => `#${t}`).join(' ') : '',
        ]
          .filter(Boolean)
          .join(' ');
        const uNorm = normalizeForSearch(userNoteText);
        let uScore = qNorm && uNorm.includes(qNorm) ? 12 : 0;
        for (const term of terms) {
          if (term.length < 2 && terms.length > 1) continue;
          if (uNorm.includes(term)) uScore += 3.5;
        }
        if (uScore > 0) {
          hits.push({
            docId: doc.id,
            docTitle: doc.title,
            folderId: doc.folderId,
            paragraphId: para.id,
            paragraphIndex: para.index,
            matchIn: 'user_note',
            snippet: buildSnippet(userNoteText, terms),
            score: uScore,
          });
        }
      }

      const thread = notes[para.id];
      if (thread && thread.messages.length > 0) {
        const combinedNotes = thread.messages.map((m) => m.content).join('\n');
        const noteNorm = normalizeForSearch(combinedNotes);
        let noteScore = qNorm && noteNorm.includes(qNorm) ? 9 : 0;
        for (const term of terms) {
          if (term.length < 2 && terms.length > 1) continue;
          if (noteNorm.includes(term)) noteScore += 2.5;
        }
        if (noteScore > 0) {
          hits.push({
            docId: doc.id,
            docTitle: doc.title,
            folderId: doc.folderId,
            paragraphId: para.id,
            paragraphIndex: para.index,
            matchIn: 'note',
            snippet: buildSnippet(combinedNotes, terms),
            score: noteScore,
          });
        }
      }
    }
  }

  // Also search standalone notes in "我的筆記" folder!
  const includeStandalone = !docIds || docIds.length === 0 || docIds.includes('__standalone_notes__');
  if (includeStandalone) {
    for (const sNote of getStandaloneNotes()) {
      const hay = `${sNote.title}\n${sNote.content}\n${sNote.tags.map((t) => `#${t}`).join(' ')}`;
      const hNorm = normalizeForSearch(hay);
      let sScore = qNorm && hNorm.includes(qNorm) ? 12 : 0;
      for (const term of terms) {
        if (term.length < 2 && terms.length > 1) continue;
        if (hNorm.includes(term)) sScore += 3.5;
      }
      if (sScore > 0) {
        hits.push({
          docId: '__standalone_notes__',
          docTitle: `📝 我的筆記 · ${sNote.title}`,
          paragraphId: sNote.id,
          paragraphIndex: 0,
          matchIn: 'standalone_note',
          snippet: buildSnippet(`${sNote.title}：${sNote.content}`, terms),
          score: sScore,
        });
      }
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

export interface ReaderDocMetaHit {
  docId: string;
  title: string;
  authors?: string;
  citation?: string;
  folderId?: string;
  tags: string[];
  sourceLang: string;
  paragraphCount: number;
  matchedFields: ('title' | 'authors' | 'citation' | 'tags' | 'outline')[];
  matchedHeadings: {
    title: string;
    paragraphId: string;
    paragraphIndex: number;
    level: number;
  }[];
  score: number;
}

export interface ReaderPassageMatch {
  paragraphId: string;
  paragraphIndex: number;
  pageRange?: string;
  matchIn: 'source' | 'translation' | 'gloss' | 'user_note' | 'note';
  snippet: string;
  score: number;
}

export interface ReaderDocPassageGroup {
  docId: string;
  title: string;
  authors?: string;
  folderId?: string;
  tags: string[];
  totalHits: number;
  topScore: number;
  matches: ReaderPassageMatch[];
}

export interface ReaderSearchResult {
  query: string;
  normalizedTerms: string[];
  scope: 'all' | 'metadata' | 'fulltext';
  documents: ReaderDocMetaHit[];
  groupedPassages: ReaderDocPassageGroup[];
  totalDocumentMatches: number;
  totalPassageDocs: number;
  totalPassageHits: number;
  elapsedMs: number;
}

function scoreNormalizedField(normText: string, qNorm: string, terms: string[], exactWeight: number, termWeight: number): number {
  if (!normText) return 0;
  let s = 0;
  if (qNorm && normText.includes(qNorm)) {
    s += exactWeight;
  }
  let matchedTerms = 0;
  for (const t of terms) {
    if (normText.includes(t)) {
      s += termWeight;
      matchedTerms++;
    }
  }
  if (terms.length > 1 && matchedTerms === terms.length) {
    s += exactWeight * 0.6;
  }
  return s;
}

/**
 * Unified Reader Library & Full-Text Search:
 *  - Metadata search: matches author, paper/monograph title, citation, tags, and section outline headings.
 *  - Full-text keyword search: searches all paragraphs (source, translation, Leipzig gloss, user notes,
 *    and Gemini notes) across the entire library, grouped by document with hit counts & highlighted snippets.
 *  - Diacritic-insensitive (Atisa <-> Atiśa / Atīśa) and Traditional/Simplified unified (阿底峽 <-> 阿底峡).
 */
export function searchReaderLibrary(params: {
  query: string;
  scope?: 'all' | 'metadata' | 'fulltext';
  folderId?: string;
  maxDocs?: number;
  maxPassageDocs?: number;
  maxMatchesPerDoc?: number;
}): ReaderSearchResult {
  const started = Date.now();
  const q = params.query.trim();
  const scope = params.scope || 'all';
  const maxDocs = params.maxDocs ?? 50;
  const maxPassageDocs = params.maxPassageDocs ?? 40;
  const maxMatchesPerDoc = params.maxMatchesPerDoc ?? 5;

  if (!q) {
    return {
      query: '',
      normalizedTerms: [],
      scope,
      documents: [],
      groupedPassages: [],
      totalDocumentMatches: 0,
      totalPassageDocs: 0,
      totalPassageHits: 0,
      elapsedMs: 0,
    };
  }

  const qNorm = normalizeForSearch(q);
  const terms = tokenizeSearchQuery(q);
  const effectiveTerms = terms.length > 0 ? terms : [qNorm];

  let summaries = listDocuments();
  if (params.folderId && params.folderId !== 'all') {
    if (params.folderId === 'uncategorized') {
      summaries = summaries.filter((d) => !d.folderId);
    } else {
      summaries = summaries.filter((d) => d.folderId === params.folderId);
    }
  }

  const docMatches: ReaderDocMetaHit[] = [];
  const passageGroups: ReaderDocPassageGroup[] = [];
  let totalPassageHits = 0;

  for (const summary of summaries) {
    const doc = getDocument(summary.id);
    if (!doc) continue;

    // 1. Metadata & Outline Headings search
    if (scope === 'all' || scope === 'metadata') {
      const matchedFields: ('title' | 'authors' | 'citation' | 'tags' | 'outline')[] = [];
      let metaScore = 0;

      const tScore = scoreNormalizedField(normalizeForSearch(doc.title || ''), qNorm, effectiveTerms, 24, 7);
      if (tScore > 0) {
        matchedFields.push('title');
        metaScore += tScore;
      }

      const aScore = scoreNormalizedField(normalizeForSearch(doc.authors || ''), qNorm, effectiveTerms, 26, 8);
      if (aScore > 0) {
        matchedFields.push('authors');
        metaScore += aScore;
      }

      const cScore = scoreNormalizedField(normalizeForSearch(doc.citation || ''), qNorm, effectiveTerms, 16, 5);
      if (cScore > 0) {
        matchedFields.push('citation');
        metaScore += cScore;
      }

      const tagsStr = (doc.tags || []).join(' ');
      const tagScore = scoreNormalizedField(normalizeForSearch(tagsStr), qNorm, effectiveTerms, 18, 6);
      if (tagScore > 0) {
        matchedFields.push('tags');
        metaScore += tagScore;
      }

      // Check outline headings AND heading-kind paragraphs
      const matchedHeadings: { title: string; paragraphId: string; paragraphIndex: number; level: number }[] = [];
      const seenHeadingPids = new Set<string>();
      for (const item of doc.outline || []) {
        const hNorm = normalizeForSearch(`${item.title} ${item.sourceTitle || ''}`);
        const hScore = scoreNormalizedField(hNorm, qNorm, effectiveTerms, 14, 4);
        if (hScore > 0) {
          seenHeadingPids.add(item.paragraphId);
          matchedHeadings.push({
            title: item.title,
            paragraphId: item.paragraphId,
            paragraphIndex: item.paragraphIndex,
            level: item.level,
          });
          metaScore += Math.min(hScore, 16);
        }
      }
      if (matchedHeadings.length < 5) {
        for (const para of doc.paragraphs) {
          if (para.kind !== 'heading' || seenHeadingPids.has(para.id)) continue;
          const hNorm = normalizeForSearch(`${para.source} ${para.translation}`);
          const hScore = scoreNormalizedField(hNorm, qNorm, effectiveTerms, 12, 3.5);
          if (hScore > 0) {
            seenHeadingPids.add(para.id);
            matchedHeadings.push({
              title: (para.translation || para.source).replace(/\s+/g, ' ').trim().slice(0, 110),
              paragraphId: para.id,
              paragraphIndex: para.index,
              level: para.headingLevel || 2,
            });
            metaScore += Math.min(hScore, 12);
            if (matchedHeadings.length >= 6) break;
          }
        }
      }
      if (matchedHeadings.length > 0) {
        matchedFields.push('outline');
      }

      // Require all terms to appear somewhere across the combined metadata if multi-term query
      if (matchedFields.length > 0) {
        const combinedMeta = normalizeForSearch(
          [doc.title, doc.authors, doc.citation, tagsStr, ...matchedHeadings.map((h) => h.title)].filter(Boolean).join(' '),
        );
        const allTermsPresent =
          effectiveTerms.length <= 1 || effectiveTerms.every((t) => combinedMeta.includes(t));
        if (allTermsPresent) {
          docMatches.push({
            docId: doc.id,
            title: doc.title,
            authors: Array.isArray(doc.authors) ? (doc.authors as unknown as string[]).join(', ') : doc.authors,
            citation: doc.citation,
            folderId: doc.folderId,
            tags: doc.tags || [],
            sourceLang: doc.sourceLang,
            paragraphCount: doc.paragraphs.length,
            matchedFields,
            matchedHeadings: matchedHeadings.slice(0, 4),
            score: metaScore,
          });
        }
      }
    }

    // 2. Full-Text Keyword Search across paragraphs, glosses, and notes
    if (scope === 'all' || scope === 'fulltext') {
      const notes = getNotes(doc.id);
      const docHits: ReaderPassageMatch[] = [];
      let docTotalOccurrences = 0;

      for (const para of doc.paragraphs) {
        const srcNorm = normalizeForSearch(para.source);
        const zhNorm = normalizeForSearch(para.translation);
        const glossNorm = para.glossMarkdown ? normalizeForSearch(para.glossMarkdown) : '';
        const userNorm = para.userNote ? normalizeForSearch(para.userNote) : '';

        // Fast-path check for multi-term queries: require exact phrase OR all terms in the paragraph
        const combinedParaNorm = `${srcNorm} ${zhNorm} ${glossNorm} ${userNorm}`;
        const hasExact = qNorm.length > 0 && combinedParaNorm.includes(qNorm);
        const hasAllTerms =
          hasExact ||
          (effectiveTerms.length > 0 && effectiveTerms.every((t) => combinedParaNorm.includes(t)));

        if (hasAllTerms) {
          const srcScore = scoreNormalizedField(srcNorm, qNorm, effectiveTerms, 12, 3.5);
          const zhScore = scoreNormalizedField(zhNorm, qNorm, effectiveTerms, 12, 3.5);
          const glossScore = glossNorm ? scoreNormalizedField(glossNorm, qNorm, effectiveTerms, 10, 3) : 0;
          const userScore = userNorm ? scoreNormalizedField(userNorm, qNorm, effectiveTerms, 13, 4) : 0;

          let bestIn: ReaderPassageMatch['matchIn'] = 'source';
          let bestScore = srcScore;
          let snippetBase = para.source;

          if (zhScore > bestScore) {
            bestIn = 'translation';
            bestScore = zhScore;
            snippetBase = para.translation;
          }
          if (glossScore > bestScore) {
            bestIn = 'gloss';
            bestScore = glossScore;
            snippetBase = para.glossMarkdown || para.source;
          }
          if (userScore > bestScore) {
            bestIn = 'user_note';
            bestScore = userScore;
            snippetBase = para.userNote || para.source;
          }

          if (bestScore > 0) {
            const occ = Math.max(
              1,
              countNormalizedOccurrences(
                bestIn === 'translation' ? zhNorm : bestIn === 'gloss' ? glossNorm : bestIn === 'user_note' ? userNorm : srcNorm,
                qNorm,
                effectiveTerms,
              ),
            );
            docTotalOccurrences += occ;
            docHits.push({
              paragraphId: para.id,
              paragraphIndex: para.index,
              pageRange: para.pageRange,
              matchIn: bestIn,
              snippet: buildSnippet(snippetBase, effectiveTerms, 230),
              score: bestScore + Math.min(occ, 5) * 0.5,
            });
          }
        }

        // Also check saved Gemini Q&A notes on this paragraph
        const thread = notes[para.id];
        if (thread && thread.messages.length > 0) {
          const combinedNotes = thread.messages.map((m) => m.content).join('\n');
          const nNorm = normalizeForSearch(combinedNotes);
          const nHas =
            (qNorm.length > 0 && nNorm.includes(qNorm)) ||
            (effectiveTerms.length > 0 && effectiveTerms.every((t) => nNorm.includes(t)));
          if (nHas) {
            const nScore = scoreNormalizedField(nNorm, qNorm, effectiveTerms, 9, 2.5);
            if (nScore > 0) {
              docTotalOccurrences += 1;
              docHits.push({
                paragraphId: para.id,
                paragraphIndex: para.index,
                pageRange: para.pageRange,
                matchIn: 'note',
                snippet: buildSnippet(combinedNotes, effectiveTerms, 210),
                score: nScore,
              });
            }
          }
        }
      }

      if (docHits.length > 0) {
        docHits.sort((a, b) => b.score - a.score || a.paragraphIndex - b.paragraphIndex);
        totalPassageHits += docTotalOccurrences;
        passageGroups.push({
          docId: doc.id,
          title: doc.title,
          authors: Array.isArray(doc.authors) ? (doc.authors as unknown as string[]).join(', ') : doc.authors,
          folderId: doc.folderId,
          tags: doc.tags || [],
          totalHits: docTotalOccurrences,
          topScore: docHits[0].score + Math.log2(docHits.length + 1) * 3,
          matches: docHits.slice(0, maxMatchesPerDoc),
        });
      }
    }
  }

  docMatches.sort((a, b) => b.score - a.score);
  passageGroups.sort((a, b) => b.topScore - a.topScore || b.totalHits - a.totalHits);

  return {
    query: q,
    normalizedTerms: effectiveTerms,
    scope,
    documents: docMatches.slice(0, maxDocs),
    groupedPassages: passageGroups.slice(0, maxPassageDocs),
    totalDocumentMatches: docMatches.length,
    totalPassageDocs: passageGroups.length,
    totalPassageHits,
    elapsedMs: Date.now() - started,
  };
}

/**
 * Syncs selected (or all unsynced) documents into a persistent Google Cloud Gemini File Search Store.
 */
export async function syncDocumentsToGeminiCloud(docIds?: string[]): Promise<{
  storeName: string;
  syncedCount: number;
  skippedCount: number;
  errors: { docId: string; title: string; error: string }[];
}> {
  const ai = getClient();
  const settings = getSettings();

  let storeName = settings.cloudFileSearchStoreName;
  if (!storeName) {
    const store = await ai.fileSearchStores.create({
      config: {
        displayName: 'Vyutpatti Academic Knowledge Base',
        embeddingModel: 'models/gemini-embedding-2',
      },
    });
    if (!store.name) {
      throw new Error('建立 Google Cloud Gemini File Search Store 失敗。');
    }
    storeName = store.name;
    saveSettings({ cloudFileSearchStoreName: storeName });
  }

  const summaries = listDocuments();
  const targets =
    docIds && docIds.length > 0
      ? summaries.filter((d) => docIds.includes(d.id))
      : summaries;

  let syncedCount = 0;
  let skippedCount = 0;
  const errors: { docId: string; title: string; error: string }[] = [];

  for (const summary of targets) {
    const doc = getDocument(summary.id);
    if (!doc || doc.paragraphs.length === 0) {
      skippedCount += 1;
      continue;
    }
    if (doc.cloudSyncedAt && doc.cloudSyncedAt >= doc.updatedAt) {
      skippedCount += 1;
      continue;
    }

    const notes = getNotes(doc.id);
    const enrichedMd = exportObsidianNotesMarkdown(doc, notes);
    const tmpFile = path.join(os.tmpdir(), `vyutpatti_cloud_${doc.id}.md`);
    fs.writeFileSync(tmpFile, enrichedMd, 'utf-8');

    try {
      let op = await ai.fileSearchStores.uploadToFileSearchStore({
        file: tmpFile,
        fileSearchStoreName: storeName,
        config: {
          displayName: doc.title.slice(0, 120),
          mimeType: 'text/markdown',
        },
      });

      let polls = 0;
      while (!op.done && polls < 24) {
        await new Promise((r) => setTimeout(r, 2500));
        op = await ai.operations.get({ operation: op });
        polls += 1;
      }

      doc.cloudSyncedAt = new Date().toISOString();
      saveDocument(doc);
      syncedCount += 1;
    } catch (err) {
      errors.push({
        docId: doc.id,
        title: doc.title,
        error: err instanceof Error ? err.message : '上傳失敗',
      });
    } finally {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
  }

  // Also sync standalone notes bundle into Google Cloud File Search Store if present
  const standaloneNotes = getStandaloneNotes();
  if (standaloneNotes.length > 0) {
    const notesMd = [
      '# Vyutpatti 我的獨立研讀筆記合集',
      '',
      ...standaloneNotes.map(
        (n) =>
          `## ${n.title}\n${n.tags.length ? `標籤：${n.tags.map((t) => `#${t}`).join(' ')}\n` : ''}\n${n.content}\n`,
      ),
    ].join('\n');
    const tmpNotes = path.join(os.tmpdir(), 'vyutpatti_cloud_standalone_notes.md');
    fs.writeFileSync(tmpNotes, notesMd, 'utf-8');
    try {
      let op = await ai.fileSearchStores.uploadToFileSearchStore({
        file: tmpNotes,
        fileSearchStoreName: storeName,
        config: {
          displayName: 'Vyutpatti 我的獨立研讀筆記合集',
          mimeType: 'text/markdown',
        },
      });
      let polls = 0;
      while (!op.done && polls < 18) {
        await new Promise((r) => setTimeout(r, 2000));
        op = await ai.operations.get({ operation: op });
        polls += 1;
      }
      syncedCount += 1;
    } catch (err) {
      errors.push({
        docId: '__standalone_notes__',
        title: '我的獨立研讀筆記合集',
        error: err instanceof Error ? err.message : '上傳失敗',
      });
    } finally {
      try {
        fs.unlinkSync(tmpNotes);
      } catch {
        // ignore
      }
    }
  }

  return { storeName, syncedCount, skippedCount, errors };
}

/**
 * Packs selected documents into a NotebookLM-style grounded context with [S1 §4] handles.
 */
function buildSelectedSourcesContext(
  selectedDocIds: string[],
  question: string,
  maxChars = 180_000,
): { contextText: string; sourceRefs: KbSourceRef[] } {
  const includeStandalone = selectedDocIds.includes('__standalone_notes__');
  const docs: DocumentRecord[] = [];
  for (const id of selectedDocIds) {
    if (id === '__standalone_notes__') continue;
    const d = getDocument(id);
    if (d && d.paragraphs.length > 0) docs.push(d);
  }

  const sourceRefs: KbSourceRef[] = docs.map((d, idx) => ({
    sourceIndex: idx + 1,
    docId: d.id,
    docTitle: d.title,
  }));

  const standaloneNotes = includeStandalone ? getStandaloneNotes() : [];
  const standaloneSourceIndex = standaloneNotes.length > 0 ? sourceRefs.length + 1 : 0;
  if (standaloneNotes.length > 0) {
    sourceRefs.push({
      sourceIndex: standaloneSourceIndex,
      docId: '__standalone_notes__',
      docTitle: `📝 我的獨立筆記合集 (${standaloneNotes.length} 篇)`,
    });
  }

  if (docs.length === 0 && standaloneNotes.length === 0) {
    return { contextText: '', sourceRefs };
  }

  const totalUnits = docs.length + (standaloneNotes.length > 0 ? 1 : 0);
  const perDocBudget = Math.floor(maxChars / Math.max(1, totalUnits));
  const terms = tokenizeQuery(question);
  const blocks: string[] = [];

  docs.forEach((doc, idx) => {
    const sNum = idx + 1;
    const notes = getNotes(doc.id);
    const header = `=== [S${sNum}] ${doc.title}${doc.authors ? ` (${doc.authors})` : ''} ===`;

    // Check total length of this document (including user handwritten notes, bookmarks & Gemini notes!)
    const fullParas = doc.paragraphs.map((p) => {
      const userNoteBlock = p.userNote?.trim()
        ? `\n[我的手寫筆記${p.bookmarked ? ' · ★書籤' : ''}${p.tags?.length ? ` · ${p.tags.map((t) => `#${t}`).join(' ')}` : ''}] ${p.userNote.trim()}`
        : p.bookmarked
          ? '\n[★使用者重點書籤段落]'
          : '';
      const noteThread = notes[p.id];
      const noteSnippet =
        noteThread && noteThread.messages.length > 0
          ? `\n[Gemini 研讀筆記] ${noteThread.messages
              .filter((m) => m.role === 'assistant')
              .map((m) => m.content.slice(0, 600))
              .join(' | ')}`
          : '';
      return `[S${sNum} §${p.index + 1}]\n原文：${p.source}\n譯文：${p.translation}${userNoteBlock}${noteSnippet}`;
    });

    const joined = fullParas.join('\n\n');
    if (joined.length <= perDocBudget) {
      blocks.push(`${header}\n${joined}`);
    } else {
      // Score paragraphs by query relevance + boost bookmarked & user-annotated paragraphs!
      const scored = doc.paragraphs.map((p, pIdx) => {
        let score =
          (p.kind === 'heading' ? 4 : pIdx < 2 ? 3 : 0) +
          (p.userNote?.trim() ? 6 : 0) +
          (p.bookmarked ? 4 : 0);
        const hay = `${p.source} ${p.translation} ${p.userNote || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
        for (const t of terms) {
          if (t.length >= 2 && hay.includes(t)) score += 5;
        }
        return { pIdx, score, text: fullParas[pIdx] };
      });
      scored.sort((a, b) => b.score - a.score);
      const pickedIndices = new Set<number>();
      let used = 0;
      for (const item of scored) {
        if (used + item.text.length > perDocBudget && pickedIndices.size > 0) continue;
        pickedIndices.add(item.pIdx);
        used += item.text.length + 2;
      }
      const ordered = Array.from(pickedIndices)
        .sort((a, b) => a - b)
        .map((i) => fullParas[i]);
      blocks.push(`${header}\n（已依問題相關度與筆記書籤精選 ${ordered.length}/${doc.paragraphs.length} 段）\n${ordered.join('\n\n')}`);
    }
  });

  if (standaloneNotes.length > 0) {
    const header = `=== [S${standaloneSourceIndex}] 📝 我的獨立研讀筆記資料夾 (${standaloneNotes.length} 篇) ===`;
    const body = standaloneNotes
      .map(
        (n, idx) =>
          `[S${standaloneSourceIndex} 筆記#${idx + 1}] ${n.title}${n.tags.length ? ` (${n.tags.map((t) => `#${t}`).join(' ')})` : ''}\n${n.content}`,
      )
      .join('\n\n');
    blocks.push(`${header}\n${body.slice(0, perDocBudget)}`);
  }

  return {
    contextText: blocks.join('\n\n────────────────────────────────\n\n'),
    sourceRefs,
  };
}

export async function streamKnowledgeBaseAsk(params: {
  question: string;
  selectedDocIds: string[];
  model: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  useCloudStore: boolean;
  useGoogleSearch: boolean;
  useLocalOllama?: boolean;
  localOllamaModel?: string;
  previousInteractionId?: string;
  onTextDelta?: (text: string) => void;
  onThoughtDelta?: (text: string) => void;
  onCitations?: (citations: CitationItem[]) => void;
}): Promise<{
  fullText: string;
  thoughtSummary: string;
  sources: KbSourceRef[];
  citations: CitationItem[];
  interactionId?: string;
  usedCloudStore: boolean;
  modelUsed?: string;
}> {
  const settings = getSettings();
  const cloudStoreName = settings.cloudFileSearchStoreName;
  const shouldUseCloud = Boolean(!params.useLocalOllama && params.useCloudStore && cloudStoreName);

  const { contextText, sourceRefs } = buildSelectedSourcesContext(
    params.selectedDocIds,
    params.question,
    params.useLocalOllama ? 22_000 : 180_000,
  );

  const isEn = (settings.appLanguage || 'zh') === 'en';
  const systemInstruction = isEn
    ? `You are Vyutpatti's 【NotebookLM-Grade Cross-Document Academic Knowledge Base Assistant】 specializing in Buddhist Studies, Tibetology, Indology, Tangut Philology, and Historical-Comparative Linguistics.

## Core Rules
1. **Grounded Synthesis**: Prioritize and ground answers strictly in the user's selected library documents; cite sources inline at the end of claims using \`[S1 §4]\`, \`[S2 §11]\`, or \`[S1 §3; S2 §8]\`.
2. **Distinguish Library vs. External Knowledge**: If a point is not directly discussed in the selected library documents, explicitly state so before supplementing with search or general scholarly knowledge; never fabricate citations.
3. **Respond entirely in academic English**, accurately preserving Sanskrit IAST, Classical Tibetan Unicode/Wylie, Tangut Unicode, and HMST scholarly formatting.
4. **Deep Comparative Synthesis**: Go beyond summary—compare arguments, terminology, intellectual lineages, and methodology across papers.${getStyleGuidePromptBlock('generalQA')}`
    : `你是 Vyutpatti 的【NotebookLM 級跨文獻學術知識庫助手】，專精於佛教研究、藏學、梵語印度學、西夏學與歷史比較語言學。

## 核心規則
1. **嚴格基於書庫來源回答（Grounded Synthesis）**：優先且嚴格根據使用者勾選的知識庫文獻回答；每當引用某篇文獻的論點、原典例句或細節時，必須在句末標註明確的來源編號與段落號，格式例如 \`[S1 §4]\`、\`[S2 §11]\`（若是綜合多篇則寫 \`[S1 §3; S2 §8]\`）。
2. **清楚區分來源與外部知識**：若某問題在已勾選的文獻中沒有直接提及，請明確說明「在目前已勾選的書庫文獻中未直接討論此點」，再決定是否結合聯網檢索或學界常識補充，絕不張冠李戴或捏造引文。
3. **全程使用繁體中文**，精準保留梵文 IAST、古典藏文 Unicode/Wylie、西夏文與 HMST 學術引著格式。
4. **深度整合與批判比較**：不只羅列摘要，請主動進行跨論文的觀點對照、術語對勘、思想譜系梳理與方法論比較。${getStyleGuidePromptBlock('generalQA')}`;

  if (params.useLocalOllama) {
    const promptWithContext = [
      contextText
        ? isEn
          ? `[Selected Knowledge Base Sources (${sourceRefs.length})]\n${contextText}`
          : `【已勾選的知識庫來源（共 ${sourceRefs.length} 篇）】\n${contextText}`
        : '',
      isEn ? `\n[User Question]\n${params.question}` : `\n【使用者跨文獻提問】\n${params.question}`,
    ]
      .filter(Boolean)
      .join('\n');
    const res = await streamLocalOllamaChat({
      systemInstruction,
      userPrompt: promptWithContext,
      model: params.localOllamaModel,
      onTextDelta: params.onTextDelta,
      onThoughtDelta: params.onThoughtDelta,
    });
    return {
      fullText: res.fullText,
      thoughtSummary: res.thoughtSummary,
      sources: sourceRefs,
      citations: [],
      usedCloudStore: false,
      modelUsed: `ollama:${res.modelUsed}`,
    };
  }

  if (isOpenAiCompatActive()) {
    const promptWithContext = [
      contextText
        ? isEn
          ? `[Selected Knowledge Base Sources (${sourceRefs.length})]\n${contextText}`
          : `【已勾選的知識庫來源（共 ${sourceRefs.length} 篇）】\n${contextText}`
        : '',
      isEn ? `\n[User Question]\n${params.question}` : `\n【使用者跨文獻提問】\n${params.question}`,
    ]
      .filter(Boolean)
      .join('\n');
    const res = await streamOpenAiCompatChat({
      systemInstruction,
      userPrompt: promptWithContext,
      model: params.model,
      onTextDelta: params.onTextDelta,
      onThoughtDelta: params.onThoughtDelta,
    });
    recordUsage({
      feature: 'kb_chat',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      googleSearchUsed: false,
      label: `知識庫 (${params.selectedDocIds.length}篇 · ${res.provider})`,
    });
    return {
      fullText: res.fullText,
      thoughtSummary: res.thoughtSummary,
      sources: sourceRefs,
      citations: [],
      usedCloudStore: false,
    };
  }

  const ai = getClient();

  const inputPrompt = params.previousInteractionId
    ? isEn
      ? `[Cross-Document Follow-up]\n${params.question}`
      : `【接續跨文獻追問】\n${params.question}`
    : [
        contextText
          ? isEn
            ? `[Selected Knowledge Base Sources (${sourceRefs.length})]\n${contextText}`
            : `【已勾選的知識庫來源（共 ${sourceRefs.length} 篇）】\n${contextText}`
          : isEn
            ? '[Knowledge Base Sources] Search the user’s synced cloud academic library via File Search.'
            : '【知識庫來源】請透過雲端 File Search 工具檢索使用者已同步的學術書庫。',
        isEn ? `\n[User Question]\n${params.question}` : `\n【使用者跨文獻提問】\n${params.question}`,
      ].join('\n');

  const tools: Array<
    | { type: 'google_search' }
    | { type: 'file_search'; file_search_store_names: string[] }
  > = [];
  if (shouldUseCloud && cloudStoreName) {
    tools.push({
      type: 'file_search',
      file_search_store_names: [cloudStoreName],
    });
  }
  if (params.useGoogleSearch) {
    tools.push({ type: 'google_search' });
  }

  const stream = await ai.interactions.create({
    model: params.model,
    system_instruction: systemInstruction,
    input: inputPrompt,
    previous_interaction_id: params.previousInteractionId,
    tools: tools.length > 0 ? tools : undefined,
    generation_config: {
      thinking_level: sanitizeThinkingLevelForModel(params.model, params.thinkingLevel),
      thinking_summaries: 'auto',
    },
    stream: true,
  });

  let fullText = '';
  let thoughtSummary = '';
  const rawCitations: CitationItem[] = [];
  let interactionId: string | undefined;
  let usage:
    | {
        total_input_tokens?: number;
        total_output_tokens?: number;
        total_thought_tokens?: number;
        total_cached_tokens?: number;
        total_tokens?: number;
      }
    | undefined;

  for await (const event of stream) {
    if (event.event_type === 'interaction.created' && event.interaction?.id) {
      interactionId = event.interaction.id;
    } else if (event.event_type === 'step.delta' && event.delta) {
      const delta = event.delta as Record<string, unknown>;
      if (delta.type === 'text' && typeof delta.text === 'string') {
        fullText += delta.text;
        params.onTextDelta?.(delta.text);
      } else if (delta.type === 'thought_summary') {
        const content = delta.content as { text?: string } | undefined;
        const t = typeof content?.text === 'string' ? content.text : typeof delta.text === 'string' ? delta.text : '';
        if (t) {
          thoughtSummary += t;
          params.onThoughtDelta?.(t);
        }
      } else if (delta.type === 'text_annotation_delta' && Array.isArray(delta.annotations)) {
        for (const ann of delta.annotations as Array<{ type?: string; title?: string; url?: string }>) {
          if (ann?.type === 'url_citation' && ann.url) {
            rawCitations.push({ title: ann.title, url: ann.url });
          }
        }
      }
    } else if (event.event_type === 'interaction.completed' && event.interaction) {
      if (event.interaction.id) interactionId = event.interaction.id;
      if (event.interaction.usage) usage = event.interaction.usage;
      const steps = event.interaction.steps;
      if (Array.isArray(steps)) {
        for (const step of steps) {
          if (step?.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part?.type === 'text' && Array.isArray(part.annotations)) {
                for (const ann of part.annotations as Array<{
                  type?: string;
                  title?: string;
                  url?: string;
                }>) {
                  if (ann?.type === 'url_citation' && ann.url) {
                    rawCitations.push({ title: ann.title, url: ann.url });
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  recordUsage({
    feature: 'kb_chat',
    model: params.model,
    usage,
    googleSearchUsed: params.useGoogleSearch,
    label: `知識庫 (${params.selectedDocIds.length}篇)`,
  });

  const seen = new Set<string>();
  const citations = rawCitations.filter((c) => {
    if (!c.url || seen.has(c.url)) return false;
    seen.add(c.url);
    return true;
  });
  if (citations.length > 0) params.onCitations?.(citations);

  return {
    fullText,
    thoughtSummary,
    sources: sourceRefs,
    citations,
    interactionId,
    usedCloudStore: shouldUseCloud,
  };
}
