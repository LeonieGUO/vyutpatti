import { GoogleGenAI } from '@google/genai';
import { resolveApiKey } from './storage.js';
import type { DocumentRecord, OutlineItem } from './types.js';
import { recordUsage } from './usageService.js';

function cleanHeadingText(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferNumberedHeadingLevel(text: string): (1 | 2 | 3 | 4) | null {
  const s = cleanHeadingText(text);
  if (!s || s.length > 140) return null;

  // e.g., 1.2.3.4 Title
  if (/^\d+\.\d+\.\d+\.\d+[\s.)、:：]/.test(s)) return 4;
  // e.g., 1.2.3 Title
  if (/^\d+\.\d+\.\d+[\s.)、:：]/.test(s)) return 3;
  // e.g., 1.2 Title
  if (/^\d+\.\d+[\s.)、:：]/.test(s)) return 2;
  // e.g., 1. Title or Chapter 1 / Part I / Section 1 / I. Title
  if (/^(?:chapter|part|section|appendix|§)\s*[0-9ivxlcdm]+/i.test(s)) return 1;
  if (/^(?:[IVXLCDM]+\.|第[一二三四五六七八九十百\d]+[章部篇])\s*/.test(s)) return 1;
  if (/^(?:[一二三四五六七八九十]+、|\d+\.\s+\S)/.test(s) && s.length <= 90) return 1;
  if (/^(?:（[一二三四五六七八九十\d]+）|第[一二三四五六七八九十\d]+節|\([a-z0-9]+\)\s+)/i.test(s) && s.length <= 90) {
    return 2;
  }
  return null;
}

/**
 * Instant zero-cost heuristic outline extraction from explicit headings and numbered sections.
 */
export function extractHeuristicOutline(doc: DocumentRecord): OutlineItem[] {
  const items: OutlineItem[] = [];
  for (const p of doc.paragraphs) {
    const zh = cleanHeadingText(p.translation || '');
    const src = cleanHeadingText(p.source || '');

    if (p.kind === 'heading') {
      const lvl = Math.min(Math.max(p.headingLevel || 1, 1), 4) as 1 | 2 | 3 | 4;
      const inferred = inferNumberedHeadingLevel(src) || inferNumberedHeadingLevel(zh);
      items.push({
        id: `ol-${p.id}`,
        paragraphId: p.id,
        paragraphIndex: p.index,
        title: zh || src || `段落 §${p.index + 1}`,
        sourceTitle: src && zh && src !== zh ? src : undefined,
        level: inferred ?? lvl,
        source: 'heuristic',
      });
      continue;
    }

    // Short bold/numbered standalone paragraphs acting as section headers in PDFs/Word/Blogs
    const primary = zh || src;
    if (primary.length > 0 && primary.length <= 100 && !/[。！？.!?]$/.test(primary)) {
      const inferred = inferNumberedHeadingLevel(src) || inferNumberedHeadingLevel(zh);
      if (inferred) {
        items.push({
          id: `ol-${p.id}`,
          paragraphId: p.id,
          paragraphIndex: p.index,
          title: zh || src,
          sourceTitle: src && zh && src !== zh ? src : undefined,
          level: inferred,
          source: 'heuristic',
        });
      }
    }
  }
  return items;
}

function buildCompactDocumentDigest(doc: DocumentRecord): string {
  const paragraphs = doc.paragraphs;
  if (paragraphs.length === 0) return '';

  // Keep full headings and concise previews of body paragraphs within ~24k chars
  const maxTotalChars = 24_000;
  const lines: string[] = [];
  let totalChars = 0;

  // If document is massive (> 320 paragraphs), always keep headings + evenly sampled paragraphs
  const stride = paragraphs.length > 320 ? Math.ceil(paragraphs.length / 260) : 1;

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const isHeading = p.kind === 'heading';
    if (!isHeading && stride > 1 && i % stride !== 0 && i !== 0 && i !== paragraphs.length - 1) {
      continue;
    }
    const zh = (p.translation || '').replace(/\s+/g, ' ').trim();
    const src = (p.source || '').replace(/\s+/g, ' ').trim();
    const snippetLimit = isHeading ? 180 : 120;
    const zhPart = zh.length > snippetLimit ? `${zh.slice(0, snippetLimit)}…` : zh;
    const srcPart = src.length > snippetLimit ? `${src.slice(0, snippetLimit)}…` : src;
    const tag = isHeading ? `HEADING(h${p.headingLevel || 1})` : p.kind.toUpperCase();
    const line = `[#${p.index} ${tag}] ZH: ${zhPart || '(無)'} | SRC: ${srcPart || '(無)'}`;

    if (totalChars + line.length > maxTotalChars && !isHeading) {
      break;
    }
    lines.push(line);
    totalChars += line.length + 1;
  }

  return lines.join('\n');
}

function extractJsonArray(raw: string): unknown[] {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  const firstBracket = candidate.indexOf('[');
  const lastBracket = candidate.lastIndexOf(']');
  if (firstBracket === -1 || lastBracket === -1 || lastBracket <= firstBracket) {
    throw new Error('AI 未回傳有效的章節結構 JSON。');
  }
  const parsed = JSON.parse(candidate.slice(firstBracket, lastBracket + 1));
  if (!Array.isArray(parsed)) {
    throw new Error('AI 回傳格式並非章節陣列。');
  }
  return parsed;
}

/**
 * Uses Gemini Interactions API to recognize hierarchical chapters, sections, and subsections
 * (even when the original PDF/Word/Blog lacks explicit Markdown headings).
 */
export async function generateAiOutline(
  doc: DocumentRecord,
  model = 'gemini-4-hydrogen',
): Promise<OutlineItem[]> {
  if (!doc.paragraphs || doc.paragraphs.length === 0) {
    return [];
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('尚未設定 Gemini API Key，無法執行 AI 章節結構識別。請先於右上角「設定」填入 API Key。');
  }

  const digest = buildCompactDocumentDigest(doc);
  const systemInstruction = `你是專精佛教學、藏學、梵語／西夏語語文學與人文學術論文結構分析的編輯助手。
你的任務是閱讀一份論文（含繁體中文譯文與原文）的段落索引，精準識別整篇文章的「章 → 小節 → 次小節」層級從屬關係。

規則：
1. 優先識別文中既有的明確標題（如 I., II., 1., 1.1, 1.2, 2., Abstract, Introduction, Conclusion, 附錄、參考文獻、藏文/梵文科判標題等），並精準判斷它們的父子層級（level: 1 為大章／一級節，2 為小節，3 為次小節，4 為細目）。
2. 若文章本身缺乏明確標題（例如長篇部落格、連續論述或 PDF 轉譯未標註標題），請依據論證轉折與主題脈絡，歸納出合理、清晰的邏輯章節與小節，並對應到該節「起始段落」的 paragraphIndex（0-based，即 [#數字] 中的數字）。
3. 每個節點的 title 請以簡練準確的繁體中文撰寫（若有編號如 1.、2.1 請保留編號方便閱讀）；若原文有對應標題請放入 sourceTitle（可省略）；summary 請用 12–28 字繁體中文概述該節核心主旨。
4. 嚴格只輸出 JSON 陣列，不要任何額外解釋或前綴文字。陣列元素格式：
   { "paragraphIndex": 0, "level": 1, "title": "一、導論與研究背景", "sourceTitle": "1. Introduction", "summary": "界定核心術語並回顧前人研究爭議" }
5. paragraphIndex 必須嚴格落在 0 到 ${doc.paragraphs.length - 1} 之間，依出現順序由小到大排列，不可重複同一個 paragraphIndex。`;

  const userPrompt = `論文標題：${doc.title}
總段落數：${doc.paragraphs.length}

以下是段落索引（[#數字] 即為 paragraphIndex）：
${digest}

請輸出此文獻的完整層級章節目錄 JSON 陣列。`;

  const ai = new GoogleGenAI({ apiKey });
  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: userPrompt,
    generation_config: {
      thinking_level: 'low',
      temperature: 0.2,
    },
  });

  const outputs = (interaction as { outputs?: Array<{ type?: string; text?: string }> }).outputs || [];
  const textParts = outputs
    .filter((o) => o?.type === 'text' && typeof o.text === 'string')
    .map((o) => o.text || '');
  const rawText = textParts.join('\n').trim();

  const usage = (
    interaction as {
      usage?: {
        total_input_tokens?: number;
        total_output_tokens?: number;
        total_thought_tokens?: number;
        total_cached_tokens?: number;
        total_tokens?: number;
      };
    }
  ).usage;

  recordUsage({
    feature: 'outline_extract',
    model,
    usage,
    label: `章節識別 · ${doc.title.slice(0, 32)}`,
  });

  const rawItems = extractJsonArray(rawText);
  const seenParaIds = new Set<string>();
  const validated: OutlineItem[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawIdx = typeof rec.paragraphIndex === 'number' ? Math.round(rec.paragraphIndex) : -1;
    if (rawIdx < 0 || rawIdx >= doc.paragraphs.length) continue;

    const para = doc.paragraphs[rawIdx];
    if (!para || seenParaIds.has(para.id)) continue;
    seenParaIds.add(para.id);

    const rawLevel = typeof rec.level === 'number' ? Math.round(rec.level) : 1;
    const level = Math.min(Math.max(rawLevel, 1), 4) as 1 | 2 | 3 | 4;
    const title = cleanHeadingText(String(rec.title || '')) || cleanHeadingText(para.translation || para.source).slice(0, 48);
    if (!title) continue;

    const sourceTitle = rec.sourceTitle ? cleanHeadingText(String(rec.sourceTitle)) : undefined;
    const summary = rec.summary ? String(rec.summary).replace(/\s+/g, ' ').trim().slice(0, 80) : undefined;

    validated.push({
      id: `ai-ol-${para.id}`,
      paragraphId: para.id,
      paragraphIndex: para.index,
      title,
      sourceTitle: sourceTitle && sourceTitle !== title ? sourceTitle : undefined,
      level,
      summary: summary || undefined,
      source: 'ai',
    });
  }

  validated.sort((a, b) => a.paragraphIndex - b.paragraphIndex);

  // Normalize minimum level so top-level entries start cleanly at level 1
  if (validated.length > 0) {
    const minLevel = Math.min(...validated.map((v) => v.level));
    if (minLevel > 1) {
      const shift = minLevel - 1;
      for (const v of validated) {
        v.level = Math.max(1, v.level - shift) as 1 | 2 | 3 | 4;
      }
    }
  }

  return validated.length > 0 ? validated : extractHeuristicOutline(doc);
}
