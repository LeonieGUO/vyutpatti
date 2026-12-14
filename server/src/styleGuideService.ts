import * as fs from 'node:fs';
import * as path from 'node:path';
import { GoogleGenAI } from '@google/genai';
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

export function findHmstDocumentInLibrary(): { id: string; title: string } | undefined {
  const docs = listDocuments();
  const hit = docs.find((d) =>
    /hamburg manual of style|\bhmst\b/i.test(`${d.title} ${d.citation || ''}`),
  );
  return hit ? { id: hit.id, title: hit.title } : undefined;
}

export function buildDefaultHmstStyleGuide(): StyleGuideRecord {
  const now = new Date().toISOString();
  return {
    enabled: true,
    priorityMode: 'hmst_first',
    title: 'Hamburg Manual of Style for Tibetology (HMST)',
    author: 'Dorji Wangchuk (Universität Hamburg)',
    versionLabel: 'November 3, 2026',
    summary:
      '漢堡大學多傑旺秋教授（Dorji Wangchuk）編訂之藏學、印度學與佛教學學術體例標準，涵蓋語文學書寫、梵藏轉寫、腳註、一手／二手引文、參考書目與縮略語規範。',
    updatedAt: now,
    sections: {
      generalAndProse: [
        {
          ref: '§3.1',
          rule: '英文拼寫統一採美式拼寫（如 analyze）。',
          examples: 'WRITE analyze',
        },
        {
          ref: '§3.16',
          rule: '藏文／梵文寫本葉碼標記使用 fol. / fols. 與 a/b 面加行號，跨頁或跨行用短破折號 – 連接。',
          examples: 'WRITE fol. 263a6–b1; fols. 98a4–99b4',
        },
      ],
      structureAndFootnotes: [
        {
          ref: '§2.1',
          rule: '單篇論文或章節以 α 標記序言（Prologue），以 ω 標記結語（Epilogue）。',
          examples: 'WRITE α. Prologue / ω. Epilogue',
        },
        {
          ref: '§5.1–5.3',
          rule: '腳註須承載實質證據與一手／二手來源，不可過長（不宜超過半頁），且絕不在腳註中羅列完整書目資訊（完整書目一律歸於 Bibliography）。',
          examples: '§13.17 Never give full bibliographical details in the footnotes.',
        },
      ],
      punctuationAndQuotations: [
        {
          ref: '§6.7',
          rule: '英文並列項一律使用牛津逗號（Oxford / serial comma）。',
          examples: 'WRITE A, B, and C',
        },
        {
          ref: '§9.4',
          rule: '斜體詞彙中的圓括號維持正體（roman）。',
          examples: 'WRITE *ubhaya*(pra)*siddha*',
        },
      ],
      tibetanTransliterationAndNames: [
        {
          ref: '§7.8',
          rule: '藏文威利轉寫中前加字 ’a 使用彎引號 ’（Unicode U+2019）；雙 shad 置於後加字 g 之後仍寫雙 shad。',
          examples: 'WRITE ’Jang-sa-tham; bKa’ ’gyur',
        },
        {
          ref: '§8.11–8.14',
          rule: '宗派、學派與教理立場專名、大藏經部類名、卷名與藏文字體名一律視為專有名詞：大寫基字、連字號連接、正體（絕不斜體）。',
          examples:
            'WRITE Prāsaṅgika-Madhyamaka; rDzogs-chen; dBu-ma-thal-’gyur-ba; dKon-brtsegs; vol. Kha; dBu-can, dBu-med / NOT dbu can',
        },
      ],
      sanskritAndOtherScripts: [
        {
          ref: '§9.1–9.3',
          rule: '梵文一律採完整 IAST 附加符號，不用英語化簡寫；所有梵文普通名詞一律小寫並斜體（複數 -s 維持正體），且不可置於英文／德文句首；引用梵文／巴利文原句不大寫首字母。',
          examples: 'WRITE *nirvāṇa*, *saṃsāra*, *pāda*s, *buddha*s / NOT nirvana, Pādas',
        },
      ],
      titlesAndTranslations: [
        {
          ref: '§12.7–12.8',
          rule: 'bKa’ ’gyur 與 bsTan ’gyur 視為書名而斜體；藏文典籍儘量使用簡稱短題。',
          examples: 'WRITE *bKa’ ’gyur*, *bsTan ’gyur*',
        },
      ],
      primarySourcesAndTextualCriticism: [
        {
          ref: '§13.7, §13.16',
          rule: '梵藏一手原典以 p. / pp. 或 fol. / fols. 標示頁碼或葉碼；伏藏（*gter ma*）文獻須在年份／說明後標明 (revealed)。',
          examples: 'WRITE Tshig mdzod chen mo (s.v. skyes lha); (revealed)',
        },
      ],
      secondaryCitations: [
        {
          ref: '§15.1–15.2',
          rule: '二手文獻簡稱引文採「作者姓氏小型大寫（SMALL CAPS）＋年份（＋冒號頁碼）」，多人合著 *et al.* 斜體。',
          examples: 'WRITE ALMOGI 2009: 123',
        },
      ],
      bibliographyAndReferences: [
        {
          ref: '§16.4–16.37',
          rule: '參考書目完整條目採 HMST 體例：書目頁碼範圍一律加 pp.；多出版地以斜線隔開；線上文獻附連結與檢索/版本資訊；藏文大藏經與寫本附 [BDRC: W...] 編號；單行本/手冊版本置於標題後（version of ...）。',
          examples:
            'Dorji Wangchuk, Hamburg Manual of Style for Tibetology (HMST), version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).',
        },
      ],
      abbreviationsAndSigla: [
        {
          ref: '§17 & Part Two',
          rule: '大藏經版本與標準工具書採用 HMST Part Two 縮略代號（如 D 德格、P 北京、N 奈塘、C 卓尼、J 麗江/姜薩當、S 斯托克宮、BDRC 等）。',
          examples: 'WRITE D (sDe-dge), P (Peking), N (sNar-thang), J (’Jang-sa-tham), [BDRC: W...]',
        },
      ],
    },
    promptPacks: {
      citationAndTitle: `【HMST 最高優先標準（版本：November 3, 2026）】
生成文獻標題、引著格式與參考書目條目時，凡 HMST 有明文規定者一律優先遵循 HMST：
1. 單行本／手冊／專著：Author Name, Book Title (Place: Publisher, Year). 若為定期更新版本手冊：Author Name, Title, version of Month Day, Year (Place: Publisher, Year).
2. 期刊論文：Author Name, “Article Title,” Journal Name Volume, no. Issue (Year): pp–pp.（書目頁碼範圍如須標記前綴採 pp.）。
3. 論文集章節：Author Name, “Chapter Title,” in Volume Title, ed. Editor Name (Place: Publisher, Year), pp. xx–yy.
4. 多個出版地以斜線分隔（如 Place1/Place2: Publisher, Year）；線上文獻／部落格保留準確日期與平台名。
5. 嚴格保留梵文 IAST（完整附加符號，如 nirvāṇa、saṃsāra）與藏文威利轉寫規範（基字大寫、連字號連接專名與宗派名，前加字 ’a 用 ’，如 bKa’ ’gyur、rDzogs-chen、dBu-ma-thal-’gyur-ba）。
6. 嚴禁捏造未出現在文本中的出版地、出版社、年份或頁碼。`,
      literatureReview: `【HMST 最高優先標準（版本：November 3, 2026）】
本篇文獻綜述在**格式書寫、引文標註、梵藏轉寫、學派命名與參考文獻**等一切維度，凡 HMST 有明文規定者，一律優先遵循 HMST 作為最高標準：
1. **外國學者與引用規範**：正文首次提及外國學者採「中文通行譯名（外文原名）」；文中簡稱引文與考釋條目若採西文引證格式，嚴格依 HMST §15（作者姓氏大寫/小型大寫＋年份，如 \`ALMOGI 2009: 45\`，多人 \`*et al.*\` 斜體）；腳註不寫完整書目，完整書目統一列於文末「參考文獻（依 HMST 體例）」。
2. **文末必附「參考文獻（HMST 體例）」**：將本次綜述涉及的核心文獻依 HMST §16 規範整理（分「一手原典／Primary Sources」與「二手研究／Secondary Sources」，嚴格格式、多地用 \`/\`、頁碼範圍用 \`pp.\`、藏文寫本/大藏經可標 \`[BDRC: W...]\` 與 HMST 版本代號如 D/P/N/C/J）。
3. **梵文與藏文格式鐵律（HMST §§7–9, 12）**：
   - 梵文普通名詞一律小寫斜體（如 *nirvāṇa*、*saṃsāra*、*pāda*s，複數 s 正體），絕不用無附加符號的英語化拼寫；
   - 宗派、學派、教理立場名、大藏經部類與字體名一律大寫正體、藏文專名以連字號連接且基字大寫（如 Prāsaṅgika-Madhyamaka、Yogācāra、rDzogs-chen、dBu-ma-thal-’gyur-ba、dKon-brtsegs、dBu-can）；
   - *bKa’ ’gyur* 與 *bsTan ’gyur* 視為書名斜體；伏藏文獻標 \`(revealed)\`；寫本葉碼採 \`fol. 263a6–b1\` 格式。`,
      translationAndFormatting: `【HMST 最高優先標準（版本：November 3, 2026）】
在翻譯與整理原文格式時，凡 HMST 有明文規定者一律優先遵循 HMST：
1. 梵文一律保留完整 IAST 附加符號，普通名詞小寫斜體（複數 s 正體），斜體詞內圓括號保持正體；宗派／學派名（如 Prāsaṅgika-Madhyamaka、Yogācāra、rDzogs-chen）大寫正體絕不斜體。
2. 藏文威利轉寫遵守基字大寫、專名連字號（如 dBu-ma-thal-’gyur-ba、Klong-chen-pa、Rong-zom-pa）與彎引號 ’；*bKa’ ’gyur*、*bsTan ’gyur* 斜體；寫本葉碼保持 \`fol. 263a6–b1\` 規範。
3. 腳註與正文編號精確同步（\`[^n]\`），保留原文 HMST 引文簡稱（如 \`ALMOGI 2009\`）與縮略代號（D/P/N/C/J、BDRC 等）。`,
      generalQA: `【HMST 最高優先標準（版本：November 3, 2026）】
回答中凡涉及學術引用、參考書目、梵藏轉寫、宗派命名與原典頁葉碼，一律優先遵循 Dorji Wangchuk 教授《漢堡藏學體例手冊 (HMST)》：
- 梵文完整 IAST、普通名詞小寫斜體；宗派／學派名正體大寫（Prāsaṅgika-Madhyamaka、rDzogs-chen）；
- 藏文威利基字大寫、專名連字號、前加字 ’a 用 ’；*bKa’ ’gyur* / *bsTan ’gyur* 斜體；寫本葉碼 \`fol. XaY–bZ\`；
- 二手文獻簡稱採 \`SURNAME Year: page\`，完整書目採 HMST §16 格式（頁碼用 \`pp.\`、多地用 \`/\`、必要時附 \`[BDRC: W...]\`）。`,
    },
    history: [
      {
        versionLabel: 'November 3, 2026',
        updatedAt: now,
        source: 'seed',
        note: '初始化 HMST 體例標準基線',
      },
    ],
  };
}

export function getStyleGuide(): StyleGuideRecord {
  const filePath = getStyleGuidePath();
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
  return guide;
}

export function saveStyleGuide(guide: StyleGuideRecord): StyleGuideRecord {
  const filePath = getStyleGuidePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  guide.updatedAt = new Date().toISOString();
  fs.writeFileSync(filePath, JSON.stringify(guide, null, 2), 'utf-8');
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

  // In Eco Token Mode, keep HMST directive compact on high-frequency translation/QA calls to save ~400-600 input tokens per request
  const ecoMode = getSettings().ecoTokenMode !== false;
  const maxLen =
    ecoMode && (context === 'translationAndFormatting' || context === 'generalQA')
      ? 900
      : ecoMode && context === 'citationAndTitle'
        ? 1100
        : 2400;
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
