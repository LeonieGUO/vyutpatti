import * as fs from 'node:fs';
import * as path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { buildDefaultHmstStyleGuide } from './defaultHmstStyleGuide.js';
import { getDataDir, getDocument, getSettings, listDocuments, resolveApiKey } from './storage.js';
import type {
  DocumentRecord,
  StyleGuidePromptContext,
  StyleGuideRecord,
} from './types.js';
import { recordUsage } from './usageService.js';

function getStyleGuidePath(): string {
  return path.join(getDataDir(), 'style_guide.json');
}

export function detectHmstVersionLabel(text: string): string | undefined {
  const m =
    text.match(/Version\s*:\s*([A-Za-z]+\s+\d{1,2},\s+\d{4})/i) ||
    text.match(/version\s+of\s+([A-Za-z]+\s+\d{1,2},\s+\d{4})/i) ||
    text.match(/\b(\d{1,2}\.\d{1,2}\.20\d{2})\b/);
  return m?.[1]?.trim();
}

function findHmstDocumentInLibrary(): { id: string; title: string } | undefined {
  const docs = listDocuments();
  const hit = docs.find((d) =>
    /hamburg manual of style|\bhmst\b/i.test(`${d.title} ${d.citation || ''}`),
  );
  return hit ? { id: hit.id, title: hit.title } : undefined;
}

let styleGuideMemCache: {
  filePath: string;
  value: StyleGuideRecord;
  mtimeMs: number;
  size: number;
  cachedAtMs: number;
} | null = null;

export function getStyleGuide(): StyleGuideRecord {
  const filePath = getStyleGuidePath();
  if (styleGuideMemCache && styleGuideMemCache.filePath === filePath) {
    if (process.env.K_SERVICE && Date.now() - styleGuideMemCache.cachedAtMs < 30_000) {
      return styleGuideMemCache.value;
    }
    try {
      const st = fs.statSync(filePath);
      if (Math.floor(st.mtimeMs) === styleGuideMemCache.mtimeMs && st.size === styleGuideMemCache.size) {
        styleGuideMemCache.cachedAtMs = Date.now();
        return styleGuideMemCache.value;
      }
    } catch {
      // fall through
    }
  }
  let guide: StyleGuideRecord | null = null;
  if (fs.existsSync(filePath)) {
    try {
      guide = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StyleGuideRecord;
    } catch {
      guide = null;
    }
  }
  if (!guide) {
    guide = buildDefaultHmstStyleGuide();
    const hmstDoc = findHmstDocumentInLibrary();
    if (hmstDoc) {
      guide.linkedDocId = hmstDoc.id;
      guide.linkedDocTitle = hmstDoc.title;
      const ver = detectHmstVersionLabel(hmstDoc.title);
      if (ver) guide.versionLabel = ver;
    }
    saveStyleGuide(guide);
  } else if (!guide.linkedDocId) {
    const hmstDoc = findHmstDocumentInLibrary();
    if (hmstDoc) {
      guide.linkedDocId = hmstDoc.id;
      guide.linkedDocTitle = hmstDoc.title;
      saveStyleGuide(guide);
    }
  }
  try {
    const st = fs.statSync(filePath);
    styleGuideMemCache = {
      filePath,
      value: guide,
      mtimeMs: Math.floor(st.mtimeMs),
      size: st.size,
      cachedAtMs: Date.now(),
    };
  } catch {
    // ignore
  }
  return guide;
}

export function saveStyleGuide(guide: StyleGuideRecord): StyleGuideRecord {
  const filePath = getStyleGuidePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  guide.updatedAt = new Date().toISOString();
  fs.writeFileSync(filePath, JSON.stringify(guide, null, 2), 'utf-8');
  try {
    const st = fs.statSync(filePath);
    styleGuideMemCache = {
      filePath,
      value: guide,
      mtimeMs: Math.floor(st.mtimeMs),
      size: st.size,
      cachedAtMs: Date.now(),
    };
  } catch {
    styleGuideMemCache = null;
  }
  return guide;
}

/**
 * Returns the concise, high-priority HMST directive block to inject into AI system prompts.
 * Returns empty string if user disabled HMST priority mode.
 */
export function getStyleGuidePromptBlock(context: StyleGuidePromptContext): string {
  const guide = getStyleGuide();
  if (!guide.enabled) return '';

  const basePack = guide.promptPacks?.[context] || '';
  if (!basePack.trim()) return '';

  // In Eco Token Mode, keep HMST directive compact while NEVER truncating the core Tibetan/Sanskrit orthography block
  const ecoMode = getSettings().ecoTokenMode !== false;
  const maxLen =
    ecoMode && (context === 'translationAndFormatting' || context === 'generalQA')
      ? 1650
      : ecoMode && context === 'citationAndTitle'
        ? 1500
        : 2800;
  const trimmedPack =
    basePack.trim().length > maxLen
      ? `${basePack.trim().slice(0, maxLen).trim()}…`
      : basePack.trim();

  const parts = [
    `\n\n## 【最高優先級學術規範：${guide.title}（現行版本：${guide.versionLabel}）】`,
    '凡 HMST 對文獻綜述、格式書寫、轉寫、腳註、參考文獻或引著標題有明文規定者，**一律優先遵循 HMST 作為最高標準**（覆蓋一般慣例）：',
    trimmedPack,
  ];

  if (guide.customAddendum?.trim()) {
    parts.push(`\n### 使用者附加規範修訂\n${guide.customAddendum.trim()}`);
  }

  return parts.join('\n');
}

/**
 * Applies a pre-extracted HMST JSON (e.g., from 0-token Antigravity workflow) into live style_guide.json.
 */
export function applyExtractedStyleGuide(
  extracted: Partial<StyleGuideRecord>,
  linkedDoc?: { id: string; title: string },
  source: 'antigravity' | 'gemini_api' | 'manual' = 'antigravity',
  note?: string,
): StyleGuideRecord {
  const current = getStyleGuide();
  const nextVersion = extracted.versionLabel || current.versionLabel;
  const now = new Date().toISOString();

  const merged: StyleGuideRecord = {
    ...current,
    title: extracted.title || current.title,
    author: extracted.author || current.author,
    versionLabel: nextVersion,
    summary: extracted.summary || current.summary,
    linkedDocId: linkedDoc?.id || extracted.linkedDocId || current.linkedDocId,
    linkedDocTitle: linkedDoc?.title || extracted.linkedDocTitle || current.linkedDocTitle,
    sections: extracted.sections ? { ...current.sections, ...extracted.sections } : current.sections,
    promptPacks: extracted.promptPacks
      ? { ...current.promptPacks, ...extracted.promptPacks }
      : current.promptPacks,
    updatedAt: now,
    history: [
      {
        versionLabel: nextVersion,
        updatedAt: now,
        source,
        note: note || `依據 ${linkedDoc?.title || current.title}（${nextVersion}）同步更新規範庫`,
      },
      ...(current.history || []),
    ].slice(0, 20),
  };

  return saveStyleGuide(merged);
}

/**
 * Re-extracts HMST rules from the linked document using Gemini API (for periodic live updates).
 */
export async function refreshStyleGuideFromDocumentWithApi(docId?: string): Promise<StyleGuideRecord> {
  const current = getStyleGuide();
  const targetId = docId || current.linkedDocId || findHmstDocumentInLibrary()?.id;
  if (!targetId) {
    throw new Error('書庫中尚未綁定 HMST 規範文檔，請先選擇或匯入 HMST 文件。');
  }
  const doc: DocumentRecord | null = getDocument(targetId);
  if (!doc) {
    throw new Error(`找不到指定文檔（${targetId}）。`);
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('尚未設定 Gemini API Key。您也可以改用「零 Token 橋接 → Antigravity」免費更新規範！');
  }

  // Pack Part One rules & abbreviations (up to ~90k chars so Gemini sees all core rules)
  const chunks: string[] = [];
  let charTotal = 0;
  for (const p of doc.paragraphs) {
    const line = `[${p.pageRange || `§${p.index + 1}`}] ${p.source}`;
    if (charTotal + line.length > 95_000) break;
    chunks.push(line);
    charTotal += line.length;
  }

  const detectedVersion =
    detectHmstVersionLabel(doc.paragraphs.slice(0, 6).map((p) => p.source).join(' ')) ||
    detectHmstVersionLabel(doc.title) ||
    new Date().toISOString().slice(0, 10);

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `你是藏學、佛教學與語文學體例專家。請從以下《Hamburg Manual of Style for Tibetology (HMST)》文本中，精準萃取出結構化規範 JSON，供閱讀器的「引著標題、文獻綜述、翻譯格式書寫、參考文獻、學術問答」全面優先遵循。

請僅輸出合法 JSON（不要 Markdown 圍欄或額外說明），格式如下：
{
  "versionLabel": "${detectedVersion}",
  "title": "Hamburg Manual of Style for Tibetology (HMST)",
  "author": "Dorji Wangchuk (Universität Hamburg)",
  "summary": "兩句繁體中文摘要",
  "sections": {
    "generalAndProse": [{"ref": "§...", "rule": "...", "examples": "..."}],
    "structureAndFootnotes": [...],
    "punctuationAndQuotations": [...],
    "tibetanTransliterationAndNames": [...],
    "sanskritAndOtherScripts": [...],
    "titlesAndTranslations": [...],
    "primarySourcesAndTextualCriticism": [...],
    "secondaryCitations": [...],
    "bibliographyAndReferences": [...],
    "abbreviationsAndSigla": [...]
  },
  "promptPacks": {
    "citationAndTitle": "350字以內精煉指令，涵蓋 HMST 引著與標題鐵律",
    "literatureReview": "550字以內精煉指令，涵蓋文獻綜述的引用、書目、梵藏轉寫、學派命名與原典標記",
    "translationAndFormatting": "450字以內精煉指令，涵蓋雙語翻譯與格式排版規範",
    "generalQA": "300字以內精煉指令，涵蓋問答與知識庫中的引文與書目規範"
  }
}

以下是 HMST 文檔內容：
${chunks.join('\n')}`;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    generation_config: {
      thinking_level: 'low',
    },
  });

  recordUsage({
    feature: 'style_guide_refresh',
    model: 'gemini-4-hydrogen',
    usage: interaction.usage,
    label: `HMST 規範同步 (${detectedVersion})`,
  });

  const raw = (interaction.output_text || '').trim();
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error('AI 未回傳有效的 HMST 規範 JSON。');
  }
  const parsed = JSON.parse(match[0]) as Partial<StyleGuideRecord>;
  return applyExtractedStyleGuide(
    parsed,
    { id: doc.id, title: doc.title },
    'gemini_api',
    `已從《${doc.title}》重新萃取 HMST 規範（版本：${parsed.versionLabel || detectedVersion}）`,
  );
}
