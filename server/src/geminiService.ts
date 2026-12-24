import { GoogleGenAI } from '@google/genai';
import { PDFDocument } from 'pdf-lib';
import { extractText } from 'unpdf';
import {
  completeOpenAiCompatChat,
  isOpenAiCompatActive,
  resolveOpenAiTranslationModel,
  streamLocalOllamaChat,
  streamOpenAiCompatChat,
} from './openaiCompatService.js';
import { buildParagraphContextPrompt, buildTranslationSystemPrompt, buildTutorSystemPrompt } from './prompts.js';
import { buildPhoneticGlossaryPromptBlock } from './phoneticGlossaryService.js';
import { getSettings, resolveApiKey } from './storage.js';
import {
  sanitizeThinkingLevelForModel,
  selectAdaptiveThinkingLevel,
} from './thinkingRouter.js';
import type { AppLanguage, CitationItem, DomainFocus, PhoneticGlossaryEntry, TutorMode } from './types.js';
import { recordUsage } from './usageService.js';

function getClient(): GoogleGenAI {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error(
      '尚未設定 Gemini API Key。請點擊右上角「設定」輸入您的 Gemini API Key，或在環境變數中設定 GEMINI_API_KEY。',
    );
  }
  return new GoogleGenAI({ apiKey });
}

export async function inspectPdfBuffer(buffer: Buffer): Promise<{ totalPages: number; title?: string; author?: string }> {
  const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  return {
    totalPages: pdfDoc.getPageCount(),
    title: pdfDoc.getTitle() || undefined,
    author: pdfDoc.getAuthor() || undefined,
  };
}

/**
 * Extracts a 1-indexed inclusive page range [startPage..endPage] into a standalone PDF base64 string.
 */
export async function slicePdfToBase64(
  buffer: Buffer,
  startPage: number,
  endPage: number,
): Promise<{ base64: string; actualStart: number; actualEnd: number; totalPages: number }> {
  const srcDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const totalPages = srcDoc.getPageCount();
  const actualStart = Math.max(1, Math.min(startPage, totalPages));
  const actualEnd = Math.max(actualStart, Math.min(endPage, totalPages));

  const newDoc = await PDFDocument.create();
  const pageIndices: number[] = [];
  for (let p = actualStart - 1; p <= actualEnd - 1; p++) {
    pageIndices.push(p);
  }
  const copiedPages = await newDoc.copyPages(srcDoc, pageIndices);
  for (const page of copiedPages) {
    newDoc.addPage(page);
  }

  const slicedBytes = await newDoc.save();
  return {
    base64: Buffer.from(slicedBytes).toString('base64'),
    actualStart,
    actualEnd,
    totalPages,
  };
}

export interface StreamCallbacks {
  onTextDelta?: (text: string) => void;
  onThoughtDelta?: (thought: string) => void;
  onCitations?: (citations: CitationItem[]) => void;
}

function dedupeCitations(list: CitationItem[]): CitationItem[] {
  const seen = new Set<string>();
  const out: CitationItem[] = [];
  for (const item of list) {
    if (!item.url) continue;
    if (seen.has(item.url)) continue;
    seen.add(item.url);
    out.push(item);
  }
  return out;
}

function extractCitationsFromAnnotations(annotations: unknown): CitationItem[] {
  if (!Array.isArray(annotations)) return [];
  const results: CitationItem[] = [];
  for (const ann of annotations) {
    if (ann && typeof ann === 'object' && 'type' in ann && (ann as { type: string }).type === 'url_citation') {
      const urlCit = ann as { title?: string; url?: string };
      if (urlCit.url) {
        results.push({ title: urlCit.title, url: urlCit.url });
      }
    }
  }
  return results;
}

async function consumeInteractionStream(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  stream: AsyncIterable<any>,
  callbacks: StreamCallbacks,
): Promise<{
  fullText: string;
  thoughtSummary: string;
  citations: CitationItem[];
  interactionId?: string;
  usage?: {
    total_input_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
    total_cached_tokens?: number;
    total_tokens?: number;
  };
}> {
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
      const delta = event.delta;
      if (delta.type === 'text' && typeof delta.text === 'string') {
        fullText += delta.text;
        callbacks.onTextDelta?.(delta.text);
      } else if (delta.type === 'thought_summary') {
        const thoughtText =
          typeof delta.content?.text === 'string'
            ? delta.content.text
            : typeof delta.text === 'string'
              ? delta.text
              : '';
        if (thoughtText) {
          thoughtSummary += thoughtText;
          callbacks.onThoughtDelta?.(thoughtText);
        }
      } else if (delta.type === 'text_annotation_delta') {
        const extracted = extractCitationsFromAnnotations(delta.annotations);
        if (extracted.length > 0) {
          rawCitations.push(...extracted);
          callbacks.onCitations?.(dedupeCitations(rawCitations));
        }
      }
    } else if (event.event_type === 'interaction.completed' && event.interaction) {
      if (event.interaction.id) {
        interactionId = event.interaction.id;
      }
      if (event.interaction.usage) {
        usage = event.interaction.usage;
      }
      // Scan completed steps for any annotations not emitted via delta
      const steps = event.interaction.steps;
      if (Array.isArray(steps)) {
        for (const step of steps) {
          if (step?.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part?.type === 'text' && Array.isArray(part.annotations)) {
                rawCitations.push(...extractCitationsFromAnnotations(part.annotations));
              }
            }
          }
        }
      }
    }
  }

  const citations = dedupeCitations(rawCitations);
  if (citations.length > 0) {
    callbacks.onCitations?.(citations);
  }

  return { fullText, thoughtSummary, citations, interactionId, usage };
}

export async function streamTranslatePdfBatch(params: {
  pdfBase64: string;
  pageRangeLabel: string;
  startPage?: number;
  endPage?: number;
  domain: DomainFocus;
  model: string;
  sampleText?: string;
  previousContextHint?: string;
  phoneticGlossary?: PhoneticGlossaryEntry[];
  targetLang?: AppLanguage;
  callbacks: StreamCallbacks;
}): Promise<{ fullText: string; thinkingLevel: string; thinkingReason: string }> {
  const targetLang: AppLanguage = params.targetLang || getSettings().appLanguage || 'zh';
  const isEn = targetLang === 'en';
  const systemInstruction = buildTranslationSystemPrompt(params.domain, targetLang);
  const decision = selectAdaptiveThinkingLevel({
    task: 'pdf_translate',
    text: params.sampleText || params.previousContextHint,
    domain: params.domain,
  });

  const exactPageGuide =
    params.startPage && params.endPage
      ? params.startPage === params.endPage
        ? isEn
          ? `This PDF slice has 1 page corresponding to original page ${params.startPage}; attach page="${params.startPage}" to every <<<PAIR ...>>> tag.`
          : `此 PDF 切片共 1 頁，對應原始文檔的第 ${params.startPage} 頁；請在每個 <<<PAIR ...>>> 加上 page="${params.startPage}"。`
        : isEn
          ? `This PDF slice spans ${params.endPage - params.startPage + 1} pages corresponding to original pages ${params.startPage}–${params.endPage}; identify the exact original page number for every paragraph and footnote and set page="N" (or page="N–M" for cross-page paragraphs) on each <<<PAIR ...>>>.`
          : `此 PDF 切片共 ${params.endPage - params.startPage + 1} 頁，依序對應原始文檔的第 ${params.startPage} 頁至第 ${params.endPage} 頁；請務必辨識每個段落與每條腳註所在的精確原始頁碼，並在每個 <<<PAIR ...>>> 加上 page="N"（跨頁段寫 page="N–M"）。`
      : '';
  const phoneticGuide = buildPhoneticGlossaryPromptBlock(params.phoneticGlossary, params.sampleText, targetLang);

  const userPrompt = (
    isEn
      ? [
          `Extract and structure all text from this PDF slice (pages: ${params.pageRangeLabel}), translating all non-English passages into rigorous scholarly English (leave <<<TRANSLATION>>> empty if a paragraph is already in English).`,
          exactPageGuide,
          phoneticGuide,
          params.previousContextHint
            ? `[Preceding Context for Terminology Consistency — Do Not Re-Translate]\n${params.previousContextHint.slice(0, 800)}`
            : '',
          'Strictly wrap every unit in <<<PAIR ...>>> <<<SOURCE>>> ... <<<TRANSLATION>>> ... <<<END>>>. Mark inline footnote numbers as [^N] and output each footnote/endnote individually as <<<PAIR kind="footnote" noteId="N" noteType="footnote|endnote" page="P">>> without omitting anything.',
        ]
      : [
          `請完整提取並逐段雙語翻譯這份 PDF 切片（頁碼範圍：${params.pageRangeLabel}）中的所有文字內容。`,
          exactPageGuide,
          phoneticGuide,
          params.previousContextHint
            ? `【前文末尾參考（確保術語與譯名一致，請勿重複翻譯前文）】\n${params.previousContextHint.slice(0, 800)}`
            : '',
          '請務必嚴格使用 <<<PAIR ...>>> <<<SOURCE>>> ... <<<TRANSLATION>>> ... <<<END>>> 格式輸出每一段；正文中的腳註編號請統一標成 [^編號]，每一條頁下注或尾注請單獨輸出為 <<<PAIR kind="footnote" noteId="編號" noteType="footnote|endnote" page="頁碼">>> 並完整翻譯，絕不省略。',
        ]
  )
    .filter(Boolean)
    .join('\n\n');

  // Mainland China / OpenAI-compatible provider path: extract PDF slice text locally via unpdf (0 token) & stream!
  if (isOpenAiCompatActive()) {
    const buf = Buffer.from(params.pdfBase64, 'base64');
    const extracted = await extractText(new Uint8Array(buf), { mergePages: false });
    const rawPages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || '')];
    const startPg = params.startPage || 1;
    const pagedText = rawPages
      .map((pgTxt, idx) => `<!--PAGE:${startPg + idx}-->\n${String(pgTxt || '').trim()}`)
      .filter((s) => s.length > 16)
      .join('\n\n');
    if (!pagedText.trim()) {
      throw new Error(
        '此 PDF 切片為純掃描圖片（無內嵌文字層），OpenAI 相容文字模型無法直接讀取影像 PDF。請先對西夏／梵藏掃描件進行 OCR，或切換為支援原生 PDF 影像的多模態引擎。',
      );
    }
    const res = await streamOpenAiCompatChat({
      systemInstruction,
      userPrompt: `${userPrompt}\n\n${isEn ? '[Extracted PDF Text by Page]' : '【本機無損提取之 PDF 逐頁原文】'}\n${pagedText}`,
      model: resolveOpenAiTranslationModel(),
      onTextDelta: params.callbacks.onTextDelta,
      onThoughtDelta: params.callbacks.onThoughtDelta,
    });
    recordUsage({
      feature: 'pdf_translate',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      label: `PDF ${params.pageRangeLabel} (${res.provider})`,
    });
    return {
      fullText: res.fullText,
      thinkingLevel: decision.thinkingLevel,
      thinkingReason: `${res.provider} · ${res.modelUsed}`,
    };
  }

  const ai = getClient();

  const stream = await ai.interactions.create({
    model: params.model,
    system_instruction: systemInstruction,
    input: [
      {
        type: 'document',
        data: params.pdfBase64,
        mime_type: 'application/pdf',
      },
      {
        type: 'text',
        text: userPrompt,
      },
    ],
    generation_config: {
      thinking_level: sanitizeThinkingLevelForModel(params.model, decision.thinkingLevel),
    },
    stream: true,
  });

  const result = await consumeInteractionStream(stream, params.callbacks);
  recordUsage({
    feature: 'pdf_translate',
    model: params.model,
    usage: result.usage,
    label: `PDF ${params.pageRangeLabel} (${decision.thinkingLevel})`,
  });
  return {
    fullText: result.fullText,
    thinkingLevel: decision.thinkingLevel,
    thinkingReason: decision.reason,
  };
}

export async function streamTranslateTextSection(params: {
  sectionText: string;
  sectionIndex: number;
  totalSections: number;
  domain: DomainFocus;
  model: string;
  previousContextHint?: string;
  phoneticGlossary?: PhoneticGlossaryEntry[];
  targetLang?: AppLanguage;
  callbacks: StreamCallbacks;
}): Promise<{ fullText: string; thinkingLevel: string; thinkingReason: string }> {
  const targetLang: AppLanguage = params.targetLang || getSettings().appLanguage || 'zh';
  const isEn = targetLang === 'en';
  const systemInstruction = buildTranslationSystemPrompt(params.domain, targetLang);
  const decision = selectAdaptiveThinkingLevel({
    task: 'text_translate',
    text: params.sectionText,
    domain: params.domain,
  });
  const phoneticGuide = buildPhoneticGlossaryPromptBlock(
    params.phoneticGlossary,
    params.sectionText,
    targetLang,
  );

  const userPrompt = (
    isEn
      ? [
          `Below is section ${params.sectionIndex + 1} / ${params.totalSections} of an academic text. Preserve all original text and translate non-English paragraphs faithfully into scholarly English using strict <<<PAIR ...>>> format (leave <<<TRANSLATION>>> empty if a paragraph is already in English). Preserve <!--PAGE:...--> markers as page="..." attributes and emit every [^N] footnote/endnote as <<<PAIR kind="footnote" noteId="N" noteType="footnote|endnote" page="...">>>.`,
          phoneticGuide,
          params.previousContextHint
            ? `[Preceding Context for Terminology Consistency — Do Not Re-Translate]\n${params.previousContextHint.slice(0, 600)}`
            : '',
          `[Source Section]\n${params.sectionText}`,
        ]
      : [
          `以下是學術論文的第 ${params.sectionIndex + 1} / ${params.totalSections} 節原文內容。請完整保留原文並逐段翻譯成繁體中文，嚴格遵守 <<<PAIR ...>>> 輸出格式，絕不遺漏任何段落或細節。若原文中含有 <!--PAGE:...--> 頁碼標記，請在每個 <<<PAIR ...>>> 加上對應的 page="..." 屬性；若含有 [^編號] 腳註／尾注引用與定義，請在譯文中保留 [^編號] 並將每條腳註單獨輸出為 <<<PAIR kind="footnote" noteId="編號" noteType="footnote|endnote" page="...">>>。`,
          phoneticGuide,
          params.previousContextHint
            ? `【前文末尾參考（保持術語一致性，請勿重複翻譯）】\n${params.previousContextHint.slice(0, 600)}`
            : '',
          `【待處理原文】\n${params.sectionText}`,
        ]
  )
    .filter(Boolean)
    .join('\n\n');

  if (isOpenAiCompatActive()) {
    const res = await streamOpenAiCompatChat({
      systemInstruction,
      userPrompt,
      model: resolveOpenAiTranslationModel(),
      onTextDelta: params.callbacks.onTextDelta,
      onThoughtDelta: params.callbacks.onThoughtDelta,
    });
    recordUsage({
      feature: 'text_translate',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      label: `分節翻譯 ${params.sectionIndex + 1}/${params.totalSections} (${res.provider})`,
    });
    return {
      fullText: res.fullText,
      thinkingLevel: decision.thinkingLevel,
      thinkingReason: `${res.provider} · ${res.modelUsed}`,
    };
  }

  const ai = getClient();

  const stream = await ai.interactions.create({
    model: params.model,
    system_instruction: systemInstruction,
    input: userPrompt,
    generation_config: {
      thinking_level: sanitizeThinkingLevelForModel(params.model, decision.thinkingLevel),
    },
    stream: true,
  });

  const result = await consumeInteractionStream(stream, params.callbacks);
  recordUsage({
    feature: 'text_translate',
    model: params.model,
    usage: result.usage,
    label: `分節翻譯 ${params.sectionIndex + 1}/${params.totalSections} (${decision.thinkingLevel})`,
  });
  return {
    fullText: result.fullText,
    thinkingLevel: decision.thinkingLevel,
    thinkingReason: decision.reason,
  };
}

export async function streamParagraphTutor(params: {
  mode: TutorMode;
  domain: DomainFocus;
  model: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  useGoogleSearch: boolean;
  paperTitle: string;
  paragraphIndex: number;
  paragraphSource: string;
  paragraphTranslation: string;
  prevParagraph?: { source: string; translation: string };
  nextParagraph?: { source: string; translation: string };
  selectedText?: string;
  userQuestion: string;
  previousInteractionId?: string;
  targetLang?: AppLanguage;
  callbacks: StreamCallbacks;
}): Promise<{
  fullText: string;
  thoughtSummary: string;
  citations: CitationItem[];
  interactionId?: string;
}> {
  const targetLang: AppLanguage = params.targetLang || getSettings().appLanguage || 'zh';
  const isEn = targetLang === 'en';
  const systemInstruction = buildTutorSystemPrompt(params.mode, params.domain, targetLang);

  if (isOpenAiCompatActive()) {
    // OpenAI-compatible stateless chat always includes full paragraph context for accurate follow-ups
    const fullContextPrompt = buildParagraphContextPrompt({
      paperTitle: params.paperTitle,
      paragraphIndex: params.paragraphIndex,
      paragraphSource: params.paragraphSource,
      paragraphTranslation: params.paragraphTranslation,
      prevParagraph: params.prevParagraph,
      nextParagraph: params.nextParagraph,
      selectedText: params.selectedText,
      userQuestion: params.userQuestion,
      targetLang,
    });
    const res = await streamOpenAiCompatChat({
      systemInstruction,
      userPrompt: fullContextPrompt,
      model: params.model,
      onTextDelta: params.callbacks.onTextDelta,
      onThoughtDelta: params.callbacks.onThoughtDelta,
    });
    recordUsage({
      feature: 'paragraph_tutor',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      googleSearchUsed: false,
      label: `${params.mode} · §${params.paragraphIndex + 1} (${res.provider})`,
    });
    return {
      fullText: res.fullText,
      thoughtSummary: res.thoughtSummary,
      citations: [],
    };
  }

  const inputPrompt = params.previousInteractionId
    ? [
        params.selectedText
          ? isEn
            ? `[Additional Highlighted Passage] "${params.selectedText}"`
            : `【補充圈選詞句】「${params.selectedText}」`
          : '',
        isEn
          ? `[Follow-up Question (Focused Paragraph §${params.paragraphIndex + 1})]\n${params.userQuestion}`
          : `【接續追問（聚焦段落 §${params.paragraphIndex + 1}）】\n${params.userQuestion}`,
      ]
        .filter(Boolean)
        .join('\n\n')
    : buildParagraphContextPrompt({
        paperTitle: params.paperTitle,
        paragraphIndex: params.paragraphIndex,
        paragraphSource: params.paragraphSource,
        paragraphTranslation: params.paragraphTranslation,
        prevParagraph: params.prevParagraph,
        nextParagraph: params.nextParagraph,
        selectedText: params.selectedText,
        userQuestion: params.userQuestion,
        targetLang,
      });

  const ai = getClient();

  const decision = selectAdaptiveThinkingLevel({
    task: 'tutor',
    text: `${params.paragraphSource}\n${params.selectedText || ''}\n${params.userQuestion}`,
    domain: params.domain,
    tutorMode: params.mode,
    requestedLevel: params.thinkingLevel,
  });
  const effectiveThinkingLevel = sanitizeThinkingLevelForModel(
    params.model,
    decision.thinkingLevel,
  );

  const enableSearch = params.useGoogleSearch || params.mode === 'sourcing';

  const stream = await ai.interactions.create({
    model: params.model,
    system_instruction: systemInstruction,
    input: inputPrompt,
    previous_interaction_id: params.previousInteractionId,
    tools: enableSearch ? [{ type: 'google_search' }] : undefined,
    generation_config: {
      thinking_level: effectiveThinkingLevel,
      thinking_summaries:
        effectiveThinkingLevel === 'medium' || effectiveThinkingLevel === 'high'
          ? 'auto'
          : undefined,
    },
    stream: true,
  });

  const result = await consumeInteractionStream(stream, params.callbacks);
  recordUsage({
    feature: 'paragraph_tutor',
    model: params.model,
    usage: result.usage,
    googleSearchUsed: enableSearch,
    label: `${params.mode} · §${params.paragraphIndex + 1}`,
  });
  return result;
}

export type VoiceDictationMode = 'ask' | 'dictate';

function normalizeAudioMimeType(rawMime?: string): string {
  const base = (rawMime || 'audio/webm').split(';')[0].trim().toLowerCase();
  if (base === 'audio/mp4' || base === 'audio/x-m4a' || base === 'video/mp4') return 'audio/m4a';
  if (base === 'video/webm') return 'audio/webm';
  if (base === 'audio/x-wav') return 'audio/wav';
  const supported = new Set([
    'audio/webm',
    'audio/ogg',
    'audio/wav',
    'audio/mp3',
    'audio/mpeg',
    'audio/m4a',
    'audio/aac',
    'audio/flac',
    'audio/opus',
  ]);
  return supported.has(base) ? base : 'audio/webm';
}

function buildVoiceSystemInstruction(mode: VoiceDictationMode, contextHint?: string): string {
  const ctxBlock = contextHint?.trim()
    ? `\n\n【目前工作區參考脈絡（用於校正專有名詞拼寫與術語，勿擅自增刪語意）】\n${contextHint.trim().slice(0, 1200)}`
    : '';

  if (mode === 'ask') {
    return `你是 Vyutpatti 學術知識庫的 AI 語音轉寫與提問整理助手（類似 Typeless）。
任務：將使用者的語音精準轉寫，並整理成清晰、精煉、可直接向學術知識庫提問的文字。
規則：
1. 去除口頭禪、猶豫詞與重複（如「嗯」「啊」「那個」「就是說」「um」「uh」「like」），若說話者中途改口，只保留最終修正後的意圖。
2. 保留原本語言（繁體中文、英文或中英混用）；中文一律輸出標準繁體中文與全形標點。
3. 精準還原佛教學、藏學、印度學、西夏學與語言學專有名詞（如梵文 IAST 轉寫、藏文威利／Unicode、西夏文、文獻書名與學者姓名）。
4. 只輸出整理後的純文字結果，不要加引號、前綴說明或回答該問題。若錄音幾乎無語音內容，回傳空字串。${ctxBlock}`;
  }

  return `你是 Vyutpatti 的學術 AI 語音輸入與潤飾引擎（類似 Typeless）。
任務：將使用者的口述語音轉寫並潤飾為自然流暢、標點規範、可直接貼入論文、筆記或通訊軟體的成品文字。
規則：
1. 自動移除口癖、停頓詞與贅字（如「嗯」「然後」「那個」「就是」「對吧」「um」「uh」）；遇到口誤或自我修正時，無縫保留最終說法。
2. 依語氣自然加上標點、分段或清單排版（若口述提到「第一、第二」或列舉項目，可自然排版）。
3. 忠實保留原意與原語種（中文輸出繁體中文，中英夾雜保持自然學術風格），不擅自擴寫未說過的論點。
4. 優先還原佛教學、語言學、藏學、梵文 IAST 與西夏學等專業術語拼寫。
5. 只輸出最終潤飾後的文字本體，不要加任何前言、結語或引號。若錄音無有效語音，回傳空字串。${ctxBlock}`;
}

/**
 * Transcribes spoken audio and applies Typeless-style academic cleanup via Gemini multimodal audio input.
 */
export async function transcribeAndPolishAudio(params: {
  audioBase64: string;
  mimeType?: string;
  mode?: VoiceDictationMode;
  contextHint?: string;
  model?: string;
}): Promise<{ text: string; modelUsed: string }> {
  const ai = getClient();
  const mode: VoiceDictationMode = params.mode === 'dictate' ? 'dictate' : 'ask';
  const settings = getSettings();
  const preferredModel =
    params.model?.trim() ||
    (settings.translationModel && settings.translationModel.startsWith('gemini')
      ? settings.translationModel
      : 'gemini-4-hydrogen');
  const model = preferredModel.startsWith('gemini') ? preferredModel : 'gemini-4-hydrogen';
  const mimeType = normalizeAudioMimeType(params.mimeType);
  const systemInstruction = buildVoiceSystemInstruction(mode, params.contextHint);

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: [
      {
        type: 'audio',
        data: params.audioBase64,
        mime_type: mimeType,
      },
      {
        type: 'text',
        text:
          mode === 'ask'
            ? '請將這段語音轉寫並整理成清晰、精煉的知識庫提問文字（只輸出最終提問文字）。'
            : '請將這段語音轉寫並以 Typeless 風格去口癖、加標點與潤飾（只輸出最終成品文字）。',
      },
    ],
    generation_config: {
      thinking_level: sanitizeThinkingLevelForModel(model, 'minimal'),
    },
  });

  recordUsage({
    feature: 'voice_dictation',
    model,
    usage: interaction.usage,
    label: mode === 'ask' ? '懸浮窗語音提問' : 'Typeless 語音聽寫潤飾',
  });

  const cleaned = (interaction.output_text || '').trim();
  return { text: cleaned, modelUsed: model };
}

/**
 * Cleans up a raw speech-to-text transcript (e.g., from free Web Speech API)
 * using whichever AI provider is currently active (Gemini or OpenAI-compatible).
 */
export async function polishDictatedText(params: {
  rawText: string;
  mode?: VoiceDictationMode;
  contextHint?: string;
  model?: string;
  useLocalOllama?: boolean;
  localOllamaModel?: string;
}): Promise<{ text: string; modelUsed: string }> {
  const raw = params.rawText.trim();
  if (!raw) {
    return { text: '', modelUsed: 'none' };
  }
  const mode: VoiceDictationMode = params.mode === 'ask' ? 'ask' : 'dictate';
  const systemInstruction = buildVoiceSystemInstruction(mode, params.contextHint);
  const userPrompt = `【原始口述逐字稿】\n${raw}\n\n請直接輸出整理與潤飾後的最終文字：`;

  if (params.useLocalOllama) {
    const res = await streamLocalOllamaChat({
      systemInstruction,
      userPrompt,
      model: params.localOllamaModel,
      temperature: 0.2,
    });
    return {
      text: res.fullText.trim() || raw,
      modelUsed: `ollama:${res.modelUsed}`,
    };
  }

  if (isOpenAiCompatActive()) {
    const res = await completeOpenAiCompatChat({
      systemInstruction,
      userPrompt,
      model: params.model,
    });
    recordUsage({
      feature: 'voice_dictation',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      label: mode === 'ask' ? '語音提問潤飾' : '語音聽寫潤飾',
    });
    return { text: res.fullText.trim() || raw, modelUsed: res.modelUsed };
  }

  const ai = getClient();
  const settings = getSettings();
  const preferredModel =
    params.model?.trim() ||
    (settings.translationModel && settings.translationModel.startsWith('gemini')
      ? settings.translationModel
      : 'gemini-4-hydrogen');
  const model = preferredModel.startsWith('gemini') ? preferredModel : 'gemini-4-hydrogen';

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: userPrompt,
    generation_config: {
      thinking_level: sanitizeThinkingLevelForModel(model, 'minimal'),
    },
  });

  recordUsage({
    feature: 'voice_dictation',
    model,
    usage: interaction.usage,
    label: mode === 'ask' ? '語音提問潤飾' : '語音聽寫潤飾',
  });

  return { text: (interaction.output_text || '').trim() || raw, modelUsed: model };
}
