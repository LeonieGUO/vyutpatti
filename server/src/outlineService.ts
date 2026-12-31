import { GoogleGenAI } from '@google/genai';
import { completeOpenAiCompatChat, isOpenAiCompatActive } from './openaiCompatService.js';
import {
  cleanHeadingText,
  extractInteractionText,
  OUTLINE_RESPONSE_SCHEMA,
  parseOutlineJsonPayload,
  validateRawOutlineItems,
} from './outlineParser.js';
import { getSettings, resolveApiKey } from './storage.js';
import type { DocumentRecord, OutlineItem } from './types.js';
import { recordUsage } from './usageService.js';

function inferNumberedHeadingLevel(text: string): (1 | 2 | 3 | 4) | null {
  const s = cleanHeadingText(text);
  if (!s || s.length > 140) return null;

  if (/^\d+\.\d+\.\d+\.\d+[\s.)、:：]/.test(s)) return 4;
  if (/^\d+\.\d+\.\d+[\s.)、:：]/.test(s)) return 3;
  if (/^\d+\.\d+[\s.)、:：]/.test(s)) return 2;
  if (/^(?:chapter|part|section|appendix|§)\s*[0-9ivxlcdm]+/i.test(s)) return 1;
  if (/^(?:[IVXLCDM]+\.|第[一二三四五六七八九十百\d]+[章部篇])\s*/.test(s)) return 1;
  if (/^(?:[一二三四五六七八九十]+、|\d+\.\s+\S)/.test(s) && s.length <= 90) return 1;
  if (
    /^(?:（[一二三四五六七八九十\d]+）|第[一二三四五六七八九十\d]+節|\([a-z0-9]+\)\s+|[αβγδεζηθ]\.\s+)/i.test(
      s,
    ) &&
    s.length <= 90
  ) {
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

function buildCompactDocumentDigest(doc: DocumentRecord, compact = false): string {
  const paragraphs = doc.paragraphs;
  if (paragraphs.length === 0) return '';

  const maxTotalChars = compact ? 14_000 : 24_000;
  const lines: string[] = [];
  let totalChars = 0;

  const targetCount = compact ? 150 : 260;
  const stride = paragraphs.length > targetCount ? Math.ceil(paragraphs.length / targetCount) : 1;

  for (let i = 0; i < paragraphs.length; i++) {
    const p = paragraphs[i];
    const isHeading = p.kind === 'heading';
    if (!isHeading && stride > 1 && i % stride !== 0 && i !== 0 && i !== paragraphs.length - 1) {
      continue;
    }
    const zh = (p.translation || '').replace(/\s+/g, ' ').trim();
    const src = (p.source || '').replace(/\s+/g, ' ').trim();
    const snippetLimit = isHeading ? 160 : compact ? 80 : 120;
    const zhPart = zh.length > snippetLimit ? `${zh.slice(0, snippetLimit)}…` : zh;
    const srcPart = src.length > snippetLimit ? `${src.slice(0, snippetLimit)}…` : src;
    const tag = isHeading ? `H${p.headingLevel || 1}` : p.kind.toUpperCase();
    const line = `[#${p.index} ${tag}] ZH: ${zhPart || '(無)'} | SRC: ${srcPart || '(無)'}`;

    if (totalChars + line.length > maxTotalChars && !isHeading) {
      continue;
    }
    lines.push(line);
    totalChars += line.length + 1;
  }

  return lines.join('\n');
}

/**
 * Uses Gemini Interactions API with Structured Output JSON Schema + automatic server-side retry
 * to recognize hierarchical chapters, sections, and subsections.
 */
export async function generateAiOutline(
  doc: DocumentRecord,
  model = 'gemini-4-neon',
): Promise<OutlineItem[]> {
  if (!doc.paragraphs || doc.paragraphs.length === 0) {
    return [];
  }

  const isEn = (getSettings().appLanguage || 'zh') === 'en';
  const systemInstruction = isEn
    ? `You are a scholarly editorial assistant specializing in Buddhist Studies, Tibetology, Indology, Tangut Philology, and humanities paper structure.
Analyze the paragraph index of the paper and identify its exact hierarchical section outline (Chapter -> Section -> Subsection -> Sub-item).

Rules:
1. Prioritize explicit headings (Part One, I., II., 1., 1.1, Abstract, Introduction, Conclusion, Appendix, References, Tibetan/Sanskrit topical outlines) with exact nesting levels (1 = major chapter/part, 2 = section, 3 = subsection, 4 = sub-item).
2. If explicit headings are sparse, infer clear logical sections anchored at each starting paragraphIndex (0-based).
3. Write concise academic English \`title\` (preserving numbering like 1., 2.1, α.), put original heading in \`sourceTitle\` (optional), and a brief 6–15 word English \`summary\` (optional).
4. paragraphIndex must be strictly increasing within 0..${doc.paragraphs.length - 1} with no duplicates.
5. Output ONLY valid JSON: {"items":[{ "paragraphIndex": 0, "level": 1, "title": "...", "sourceTitle": "...", "summary": "..." }]}`
    : `你是專精佛教學、藏學、梵語／西夏語語文學與人文學術論文結構分析的編輯助手。
你的任務是閱讀一份論文（含繁體中文譯文與原文）的段落索引，精準識別整篇文章的「章 → 小節 → 次小節 → 細目」層級從屬關係。

規則：
1. 優先識別文中既有的明確標題（如 Part One, I., II., α., β., 1., 1.1, 1.2, 2., Abstract, Introduction, Conclusion, 附錄、參考文獻、藏文/梵文科判標題等），並精準判斷父子層級（level: 1 為大章／部，2 為小節，3 為次小節，4 為細目）。
2. 若文章缺乏明確標題，請依論證轉折與主題脈絡歸納出清晰的邏輯章節，對應到該節起始段落的 paragraphIndex（0-based，即 [#數字] 中的數字）。
3. title 請以簡練準確的繁體中文撰寫（保留原編號如 1.、2.1、α.）；sourceTitle 放對應原文標題（可省略）；summary 用 10–24 字繁體中文概述主旨（可省略）。
4. paragraphIndex 必須介於 0 到 ${doc.paragraphs.length - 1} 之間，依出現順序由小到大排列，不可重複。
5. 只輸出符合 JSON 格式的物件：{"items":[{ "paragraphIndex": 0, "level": 1, "title": "...", "sourceTitle": "...", "summary": "..." }]}`;

  if (isOpenAiCompatActive()) {
    const digest = buildCompactDocumentDigest(doc, false);
    const userPrompt = `論文標題：${doc.title}\n總段落數：${doc.paragraphs.length}\n\n段落索引（[#數字] 即為 paragraphIndex）：\n${digest}\n\n請只輸出純 JSON（{"items":[...]}），不要加入多餘解釋。`;
    const res = await completeOpenAiCompatChat({
      systemInstruction,
      userPrompt,
      model,
      temperature: 0.15,
      maxTokens: 4096,
    });
    recordUsage({
      feature: 'outline_extract',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      label: `章節識別 · ${doc.title.slice(0, 32)} (${res.provider})`,
    });
    const rawItems = parseOutlineJsonPayload(res.fullText);
    const validated = validateRawOutlineItems(doc, rawItems);
    if (validated.length > 0) return validated;
    throw new Error('AI 未識別出有效的章節節點，將稍後自動重試。');
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('尚未設定 Gemini API Key，無法執行 AI 章節結構識別。請先於右上角「設定」填入 API Key。');
  }

  const ai = new GoogleGenAI({ apiKey });

  const attempts: Array<{ useSchema: boolean; compact: boolean; attemptModel: string }> = [
    { useSchema: true, compact: false, attemptModel: model },
    { useSchema: false, compact: true, attemptModel: model },
  ];

  let lastError: unknown = null;

  for (const attempt of attempts) {
    try {
      const digest = buildCompactDocumentDigest(doc, attempt.compact);
      const userPrompt = `論文標題：${doc.title}
總段落數：${doc.paragraphs.length}

段落索引（[#數字] 即為 paragraphIndex）：
${digest}

請輸出此文獻的完整層級章節目錄 JSON（{"items":[...]}）。`;

      const interaction = await ai.interactions.create({
        model: attempt.attemptModel,
        system_instruction: systemInstruction,
        input: userPrompt,
        ...(attempt.useSchema
          ? {
              response_format: {
                type: 'text' as const,
                mime_type: 'application/json' as const,
                schema: OUTLINE_RESPONSE_SCHEMA,
              },
            }
          : {}),
        generation_config: {
          thinking_level: 'low',
          temperature: 0.15,
          max_output_tokens: 4096,
        },
      });

      recordUsage({
        feature: 'outline_extract',
        model: attempt.attemptModel,
        usage: interaction.usage,
        label: `章節識別 · ${doc.title.slice(0, 32)}`,
      });

      const rawText = extractInteractionText(interaction);
      const rawItems = parseOutlineJsonPayload(rawText);
      const validated = validateRawOutlineItems(doc, rawItems);
      if (validated.length > 0) {
        return validated;
      }
      lastError = new Error('AI 未識別出有效的章節節點，將稍後自動重試。');
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('AI 章節結構識別暫時失敗，將稍後自動重試。');
}
