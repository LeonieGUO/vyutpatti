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
          rule: '藏文威利轉寫中前加字／後加字 ’a 一律使用彎撇號 ’（Unicode U+2019，禁用直撇號 \'）；g.y 結構必須保留中間句點（如 *g.Ya’ sel*）；雙 shad 置於後加字 g 之後仍寫雙 shad。',
          examples: 'WRITE ’Jang-sa-tham; *g.Ya’ sel*; *bKa’ ’gyur* / NOT \'Jang-sa-tham; gYa\' sel',
        },
        {
          ref: '§8.1–8.14',
          rule: '藏文專有名詞（人名、頭銜、宗派、寺院、地名、教義立場、大藏經部類、卷名、字體名）一律採【正體（嚴禁斜體）、連字號連接音節、每段首音節基字 ming gzhi 大寫】；藏文普通名詞與術語採【小寫斜體、空格分隔不連字】；藏文原典引文與片語採【全小寫斜體、空格分隔】。',
          examples:
            'WRITE mKhan-po dBang-phyug-bsod-nams; rNying-ma; Sa-skya; bKa’-brgyud; dGe-lugs; sDe-dge; rDzogs-chen; dBu-ma-thal-’gyur-ba; *bla ma*; *gter ma*; *dpe cha*; *snang sog gong gsum zhes pa ma gtogs* / NOT *rNying-ma*, *Sa-skya*, Mkhan po Dbang phyug bsod nams, bla ma (roman)',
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
          ref: '§12.1–12.8',
          rule: '藏文書名與典籍題名一律採【斜體（Markdown *...*）、空格分隔不連字、首音節基字 ming gzhi 大寫】，保留 g.y 句點與彎撇號 ’，省略 bzhugs so；*bKa’ ’gyur* 與 *bsTan ’gyur* 視為書名斜體；藏文典籍優先使用唯一描述性簡稱短題。',
          examples: 'WRITE *g.Ya’ sel*, *bKa’ ’gyur*, *bsTan ’gyur*, *Bu ston chos ’byung* / NOT g.Ya’ sel (roman), *g.Ya’-sel*',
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
      citationAndTitle: `【HMST 標題、引文與藏梵正字法鐵律（Dorji Wangchuk, Nov 3, 2026）】
1. 藏文正字法與斜體區分 (§7–8, §12，務必用 Markdown *...* 精確標示)：
   - 專名（人名、頭銜、宗派、寺院、地名、學派、部類、字體）：正體（嚴禁斜體）、連字號連接音節、首基字（ming gzhi）大寫，如 mKhan-po dBang-phyug-bsod-nams、rNying-ma、Sa-skya、bKa’-brgyud、dGe-lugs、sDe-dge、rDzogs-chen、dBu-ma-thal-’gyur-ba。
   - 藏文書名／典籍題名：Markdown 斜體 *...*、空格分隔不連字、首音節基字大寫，保留 g.y 句點與彎撇號 ’（U+2019），如 *g.Ya’ sel*、*bKa’ ’gyur*、*bsTan ’gyur*、*Bu ston chos ’byung*（刪 bzhugs so）。
   - 普通藏文詞彙與藏文原典引文：全小寫 Markdown 斜體、空格分隔不連字，如 *bla ma*、*dpe cha*、*snang sog gong gsum zhes pa ma gtogs*。
2. 印度與西文書名／短引／書目 (§2.4, §12–16)：
   - 英文書名全斜體（NYT maximal capitalization），論文篇名正體加雙引號；印度典籍一律用斜體梵題（重構加 *）。
   - 單行本：Author, *Book Title*. Place: Publisher, Year. 定期更新手冊：Dorji Wangchuk, *Hamburg Manual of Style for Tibetology (HMST)*, version of November 3, 2026 (Hamburg: Universität Hamburg, 2026).
   - 期刊：Author, “Article Title.” *Journal* Vol (Issue), Year, pp. X–Y. 多出版地用 /，多出版社用 &，藏地寫 Town, Region（連字號正體 Wylie），BDRC 置末 [BDRC: W...]。嚴禁捏造缺失資訊。`,
      literatureReview: `【HMST 文獻綜述與藏梵正字法鐵律（Dorji Wangchuk, Nov 3, 2026）】
1. 藏文與梵文正字法（§§7–10, §12，Markdown 必須精確執行斜體與正體區分）：
   - 藏文專名（人名、頭銜、宗派、寺院、地名、學派、部類、卷名、字體）：**正體（嚴禁加 *...*）**、連字號連接音節、每詞首個基字（ming gzhi）大寫、’a 用彎撇號 ’（U+2019），如 mKhan-po dBang-phyug-bsod-nams、rNying-ma、Sa-skya、bKa’-brgyud、dGe-lugs、Klong-chen-pa、sDe-dge、rDzogs-chen、dBu-ma-thal-’gyur-ba、dBu-can。
   - 藏文書名／典籍題名：**Markdown 斜體 *...***、空格分隔不連字、首音節基字大寫、保留 g.y 句點，如 *g.Ya’ sel*、*bKa’ ’gyur*、*bsTan ’gyur*、*Bu ston chos ’byung*。
   - 藏文普通名詞／術語與原典引文：**全小寫 Markdown 斜體 *...***、空格分隔不連字，如 *bla ma*、*gter ma*、*dpe cha*、*tshig don rig pa*、*snang sog gong gsum zhes pa ma gtogs*。
   - 梵文採完整 IAST：普通名詞小寫斜體（*nirvāṇa*, *saṃsāra*, *pāda*s 複數 -s 正體）；學派與乘名正體大寫（Prāsaṅgika-Madhyamaka, Mahāyāna, Pāramitāyāna, Mantrayāna；禁用幽靈詞 Sūtrayāna）。
2. 綜述結構與引文 (§1, §13–16)：
   - 嚴格按年代鋪排考釋史，首次提及外國學者採「通行中文譯名（外文原名）」；二手短引採 SMALL CAPS 姓氏＋年份＋冒號＋精確頁碼（ALMOGI 2009: 170–178；禁用 p./pp.、ff.、passim，短引代表著作而非人物主語；*et al.* 斜體）。
   - 文末附「參考文獻（依 HMST 體例）」：依 Primary (Indic / Tibetan / Chinese) 與 Secondary 分欄，名先姓後、年份殿後、必標 pp./fols.、多出版地用 /、寫本標 fol. XaY–bZ、伏藏標 (revealed)、存疑標 (ascribed)、BDRC 置末 [BDRC: W...]。`,
      translationAndFormatting: `【HMST 雙語翻譯與藏梵正字法最高標準（Dorji Wangchuk, Nov 3, 2026）】
1. 藏文 Wylie 正字法鐵律（§§7–8, §12，譯文與標註必須嚴格以 Markdown 區分正體／斜體）：
   - **專名／人名／頭銜／教派／寺院／地名／學派／部類／字體 → 正體（絕不斜體）、連字號連接、首基字（ming gzhi）大寫**：如 mKhan-po dBang-phyug-bsod-nams、rNying-ma、Sa-skya、bKa’-brgyud、dGe-lugs、Klong-chen-pa、sDe-dge、rDzogs-chen、dBu-ma-thal-’gyur-ba、dBu-can。
   - **藏文書名／典籍題名 → Markdown 斜體 \`*...*\`、空格分隔不連字、首音節基字大寫**（保留 g.y 句點與彎撇號 ’ U+2019）：如 *g.Ya’ sel*、*bKa’ ’gyur*、*bsTan ’gyur*、*Bu ston chos ’byung*。
   - **藏文普通名詞與原典引文／片語 → 全小寫 Markdown 斜體 \`*...*\`、空格分隔不連字**：如 *bla ma*、*gter ma*、*dpe cha*、*snang sog gong gsum zhes pa ma gtogs*。
   - 前加字／後加字 ’a 一律用彎撇號 ’（U+2019），絕不用直撇號 '；藏文引文單 shad 前空一格 |，雙 shad 連寫 ||。
2. 梵文與雙語術語 (§9–10)：
   - 梵文用完整 IAST；普通名詞小寫斜體（*nirvāṇa*, *paṇḍita*, *pāda*s 複數 -s 正體；斜體內括號正體 *ubhaya*(pra)*siddha*）；宗派／乘名正體大寫（Mahāyāna, Prāsaṅgika-Madhyamaka, Pāramitāyāna, Mantrayāna；禁用 Sūtrayāna）。
   - 雙語對照採 English (*Sanskrit*: *Tibetan*) 規範（不加 Skt./Tib.）；若原文使用藏語音寫（Phonetic Transcription），且附錄或文內有對應 Wylie，譯文須於括號內還原標準 HMST 轉寫（專名正體連字、書名與術語斜體）。
3. 翻譯與腳註 (§5, §11, §13–15, §17)：
   - 嚴守「文法句法分析 → 忠實直譯 → 學術精確流暢譯文」三階譯法，補字置方括號 [ ]；寫本葉碼寫 fol. 263a6–b1；伏藏標 (revealed)；二手短引保留 SURNAME Year: page；正文與腳註以 [^n] 精確同步，作品縮寫斜體（*MW*, *ITLR*），證本與資源正體（D, P, S, BDRC, rKTs）。`,
      generalQA: `【HMST 藏學問答與藏梵正字法鐵律（Dorji Wangchuk, Nov 3, 2026）】
所有回答、轉寫、引文與書目必須嚴格遵循 HMST（Markdown 精確標記斜體 \`*...*\` 與正體）：
1. 藏文正字法 (§§7–8, §12)：
   - 專名（人名、頭銜、宗派、地名、寺院、學派、字體）一律**正體、連字號連接、首基字（ming gzhi）大寫**：mKhan-po dBang-phyug-bsod-nams、rNying-ma、Sa-skya、bKa’-brgyud、dGe-lugs、sDe-dge、rDzogs-chen、dBu-ma-thal-’gyur-ba。
   - 藏文書名一律**斜體、空格分隔、首音節基字大寫**：*g.Ya’ sel*、*bKa’ ’gyur*、*bsTan ’gyur*。
   - 藏文普通詞彙與原典引文一律**全小寫斜體、空格分隔**：*bla ma*、*dpe cha*、*snang sog gong gsum zhes pa ma gtogs*。
   - 前加字 ’a 用彎撇號 ’（U+2019），g.y 保留句點（*g.Ya’ sel*）。
2. 梵文與引文書目 (§9, §13–17)：梵文完整 IAST、普通名詞小寫斜體（*nirvāṇa*）、學派乘名正體大寫（Prāsaṅgika-Madhyamaka, Pāramitāyāna；禁用 Sūtrayāna）。二手短引採 SURNAME Year: page（禁用 p./pp./ff./passim）；一手寫本採 fol. XaY–bZ；書目必標 pp./fols. 與 [BDRC: W...]；作品縮寫斜體（*MW*, *ITLR*），證本正體（D, P, S, BDRC, rKTs）。`,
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
