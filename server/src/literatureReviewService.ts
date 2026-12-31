import { GoogleGenAI } from '@google/genai';
import { consumeInteractionStream } from './geminiStreamConsumer.js';
import { buildLiteratureReviewSystemPrompt } from './literatureReviewPrompts.js';
import { isOpenAiCompatActive, streamOpenAiCompatChat } from './openaiCompatService.js';
import { getDocument, getSettings, resolveApiKey } from './storage.js';
import { sanitizeThinkingLevelForModel } from './thinkingRouter.js';
import type {
  AppLanguage,
  CitationItem,
  DocumentRecord,
  LiteratureReviewRecord,
  ReviewDiscipline,
  ReviewOrganizationMode,
} from './types.js';
import { recordUsage } from './usageService.js';

export { buildLiteratureReviewSystemPrompt };

function getClient(): GoogleGenAI {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error(
      '尚未設定 Gemini API Key。請先點擊右上角「設定」填入您的 Gemini API Key。',
    );
  }
  return new GoogleGenAI({ apiKey });
}

function extractYearHint(doc: DocumentRecord): string {
  const hay = `${doc.citation || ''} ${doc.title} ${doc.paragraphs
    .slice(0, 3)
    .map((p) => p.source)
    .join(' ')}`;
  const matches = hay.match(/\b(1[89]\d{2}|20[0-2]\d)\b/g);
  if (!matches || matches.length === 0) return '年份待從文中確認';
  return matches[matches.length - 1];
}

function buildReviewCorpusBundle(
  docIds: string[],
  includeUserNotes: boolean,
): { docs: DocumentRecord[]; bundleText: string } {
  const docs: DocumentRecord[] = [];
  for (const id of docIds) {
    const d = getDocument(id);
    if (d) docs.push(d);
  }
  if (docs.length === 0) {
    throw new Error('找不到所選文獻，請至少勾選一篇文獻。');
  }

  const totalBudget = 120_000;
  const perDocBudget = Math.max(4_500, Math.floor(totalBudget / docs.length));
  const sections: string[] = [];

  docs.forEach((doc, idx) => {
    const sid = `S${idx + 1}`;
    const yearHint = extractYearHint(doc);
    const headerLines = [
      `====================================================================`,
      `[${sid}] 文獻標題／引著：${doc.citation || doc.title}`,
      doc.authors ? `作者資訊：${doc.authors}` : '',
      `領域標籤：${doc.domain} ｜ 推測年份線索：${yearHint} ｜ 總段落數：${doc.paragraphs.length}`,
      `====================================================================`,
    ].filter(Boolean);

    const bodyParts: string[] = [];
    let usedChars = 0;

    for (const p of doc.paragraphs) {
      const zh = (p.translation || '').trim();
      const src = (p.source || '').trim();
      const note = includeUserNotes && p.userNote?.trim() ? p.userNote.trim() : '';

      let chunk = `[${sid} §${p.index + 1}${p.kind === 'heading' ? ' 標題' : ''}${p.bookmarked ? ' ★書籤' : ''}]\n`;
      if (zh) {
        chunk += `${zh}\n`;
        if (
          src &&
          (p.kind === 'heading' ||
            src.length <= 260 ||
            /[\u0F00-\u0FFF\u0900-\u097F\u{17000}-\u{18AFF}āīūṛṃḥśṣṇṭḍñṅ]/u.test(src))
        ) {
          chunk += `原文參考：${src.slice(0, 420)}\n`;
        }
      } else if (src) {
        chunk += `${src}\n`;
      }
      if (note) {
        chunk += `【讀者個人筆記】：${note}\n`;
      }

      if (usedChars + chunk.length > perDocBudget) {
        const remainingParas = doc.paragraphs.slice(p.index + 1);
        const tailNotes = remainingParas.filter(
          (rp) => rp.kind === 'heading' || (includeUserNotes && (rp.bookmarked || rp.userNote?.trim())),
        );
        if (tailNotes.length > 0) {
          bodyParts.push('…（中段篇幅精簡略過，以下保留後續章節標題與重點筆記）…');
          for (const tp of tailNotes.slice(0, 12)) {
            const tLine = `[${sid} §${tp.index + 1}] ${(tp.translation || tp.source).slice(0, 220)}${
              tp.userNote?.trim() ? ` ｜ 筆記：${tp.userNote.trim().slice(0, 160)}` : ''
            }`;
            bodyParts.push(tLine);
          }
        }
        break;
      }

      bodyParts.push(chunk.trim());
      usedChars += chunk.length;
    }

    sections.push([...headerLines, ...bodyParts].join('\n\n'));
  });

  return { docs, bundleText: sections.join('\n\n') };
}

export async function streamGenerateLiteratureReview(params: {
  docIds: string[];
  topic?: string;
  organizationMode: ReviewOrganizationMode;
  discipline: ReviewDiscipline;
  includeUserNotes: boolean;
  useGoogleSearch: boolean;
  model: string;
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high';
  onTextDelta: (delta: string) => void;
  onThoughtDelta: (thought: string) => void;
  onCitations: (citations: CitationItem[]) => void;
}): Promise<{
  fullText: string;
  thoughtSummary: string;
  citations: CitationItem[];
  selectedDocTitles: string[];
}> {
  const { docs, bundleText } = buildReviewCorpusBundle(params.docIds, params.includeUserNotes);

  const targetLang: AppLanguage = getSettings().appLanguage || 'zh';
  const isEn = targetLang === 'en';
  const systemInstruction = buildLiteratureReviewSystemPrompt({
    organizationMode: params.organizationMode,
    discipline: params.discipline,
    useGoogleSearch: params.useGoogleSearch,
    targetLang,
  });

  const userPrompt = (
    isEn
      ? [
          params.topic?.trim()
            ? `[Focused Research Topic]\n${params.topic.trim()}`
            : '[Review Scope]\nSynthesize the chronological Forschungsgeschichte, intellectual genealogy, thematic debates, evidential strength, and scholarly consensus across the selected works.',
          `[Selected Works (${docs.length} total)]\n${docs
            .map((d, i) => `- [S${i + 1}] ${d.citation || d.title}${d.authors ? ` (Author: ${d.authors})` : ''}`)
            .join('\n')}`,
          `[Document Excerpts & Reader Notes]\n${bundleText}`,
          'Begin writing the high-signal, concise scholarly literature review in academic English now.',
        ]
      : [
          params.topic?.trim()
            ? `【本次文獻綜述聚焦主題】\n${params.topic.trim()}`
            : '【本次文獻綜述範圍】\n全面梳理以下所選全部文獻的核心考釋史、學術譜系、研究主題與觀點交鋒。',
          `【所選文獻清單（共 ${docs.length} 篇）】\n${docs
            .map((d, i) => `- [S${i + 1}] ${d.citation || d.title}${d.authors ? `（作者：${d.authors}）` : ''}`)
            .join('\n')}`,
          `【文獻內容與讀者筆記材料】\n${bundleText}`,
          '請立即開始撰寫重點突出、絕不囉唆的繁體中文學術文獻綜述。',
        ]
  ).join('\n\n');

  if (isOpenAiCompatActive()) {
    const res = await streamOpenAiCompatChat({
      systemInstruction,
      userPrompt,
      model: params.model,
      temperature: 0.25,
      onTextDelta: params.onTextDelta,
      onThoughtDelta: params.onThoughtDelta,
    });
    recordUsage({
      feature: 'literature_review',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      googleSearchUsed: false,
      label: `${params.topic?.trim() || `文獻綜述 (${docs.length}篇)`} (${res.provider})`,
    });
    return {
      fullText: res.fullText,
      thoughtSummary: res.thoughtSummary,
      citations: [],
      selectedDocTitles: docs.map((d) => d.title),
    };
  }

  const ai = getClient();

  const stream = await ai.interactions.create({
    model: params.model,
    system_instruction: systemInstruction,
    input: userPrompt,
    tools: params.useGoogleSearch ? [{ type: 'google_search' }] : undefined,
    generation_config: {
      thinking_level: sanitizeThinkingLevelForModel(params.model, params.thinkingLevel),
      thinking_summaries: 'auto',
      temperature: 0.25,
    },
    stream: true,
  });

  const { fullText, thoughtSummary, citations, usage } = await consumeInteractionStream(stream, {
    onTextDelta: params.onTextDelta,
    onThoughtDelta: params.onThoughtDelta,
    onCitations: params.onCitations,
  });
  if (citations.length > 0) {
    params.onCitations(citations);
  }

  recordUsage({
    feature: 'literature_review',
    model: params.model,
    usage,
    googleSearchUsed: params.useGoogleSearch,
    label: params.topic?.trim()
      ? `文獻綜述 · ${params.topic.trim().slice(0, 24)} (${docs.length} 篇)`
      : `文獻綜述 (${docs.length} 篇)`,
  });

  return {
    fullText: fullText.trim(),
    thoughtSummary: thoughtSummary.trim(),
    citations,
    selectedDocTitles: docs.map((d) => d.citation || d.title),
  };
}

export function exportLiteratureReviewMarkdown(review: LiteratureReviewRecord): string {
  const lines: string[] = [
    '---',
    `title: "${review.title.replace(/"/g, '\\"')}"`,
    `tags: [vyutpatti, literature-review, ${review.discipline}]`,
    `organization: ${review.organizationMode}`,
    `model: ${review.model}`,
    `created_at: ${review.createdAt}`,
    '---',
    '',
    `# ${review.title}`,
    '',
    '## 納入綜述之文獻範圍',
    ...review.selectedDocTitles.map((t, i) => `${i + 1}. [S${i + 1}] ${t}`),
    '',
    '---',
    '',
    review.content,
    '',
  ];

  if (review.citations && review.citations.length > 0) {
    lines.push('---', '', '## 聯網核查參考來源', '');
    for (const c of review.citations) {
      if (c.url) lines.push(`- [${c.title || c.url}](${c.url})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
