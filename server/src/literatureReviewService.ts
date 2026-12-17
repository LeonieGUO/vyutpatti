import { GoogleGenAI } from '@google/genai';
import { isOpenAiCompatActive, streamOpenAiCompatChat } from './openaiCompatService.js';
import { getDocument, getSettings, resolveApiKey } from './storage.js';
import { getStyleGuidePromptBlock } from './styleGuideService.js';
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

  // Generous total budget distributed fairly across all selected papers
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

    // Prioritize headings, bookmarked/noted paragraphs, intro & conclusion, plus full body up to budget
    for (const p of doc.paragraphs) {
      const zh = (p.translation || '').trim();
      const src = (p.source || '').trim();
      const note = includeUserNotes && p.userNote?.trim() ? p.userNote.trim() : '';

      // Prefer Traditional Chinese translation + key original snippet to maximize density and avoid double-counting
      let chunk = `[${sid} §${p.index + 1}${p.kind === 'heading' ? ' 標題' : ''}${p.bookmarked ? ' ★書籤' : ''}]\n`;
      if (zh) {
        chunk += `${zh}\n`;
        // Include concise original source when it contains scholarly names, dates, or ancient scripts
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
        // Still try to include tail conclusion paragraphs if we hit budget mid-paper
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

function buildDisciplineTaxonomyGuide(discipline: ReviewDiscipline): string {
  switch (discipline) {
    case 'buddhist_studies':
      return `本批文獻屬於**佛教研究**，主題分類請優先依據實際內容劃分為合適的大主題（僅列本批文獻實質涵蓋之類別，勿硬湊空類），例如：
- **譯經與翻譯史（Translation & Translation History）**（譯例、語合傳統、漢藏梵對譯策略）
- **語文學與文本校勘（Philology & Textual Criticism）**（寫本校勘、異文比對、詞源與構詞考釋）
- **義理與哲學分析（Doctrinal & Philosophical Analysis）**（中觀、唯識、量論、因明、如來藏、教理詮釋史）
- **歷史、教團與制度脈絡（Historical & Institutional Context）**（弘傳史、宗派形成、政教與寺院網絡）
- **寫本學、目錄與藏經流傳（Manuscriptology & Canons）**（大藏經版本、敦煌／西夏寫本、題記考證）`;

    case 'linguistics':
      return `本批文獻屬於**語言學與歷史文獻學**，主題分類請優先依據實際內容劃分為合適的大主題（僅列本批文獻實質涵蓋之類別），例如：
- **歷史音韻與擬音（Historical Phonology & Reconstruction）**（聲韻系統、音變規律、GX/GHC 等擬音比較）
- **形態學與構詞機制（Morphology & Word Formation）**（動詞詞幹、人稱一致、趨向前綴、複合詞與派生）
- **句法結構與語義語用（Syntax, Semantics & Pragmatics）**（格助詞、作格性、名物化、語序與資訊結構）
- **語源學與歷史比較語言學（Etymology & Comparative Linguistics）**（漢藏／印歐同源關係、借詞與語言接觸）
- **文字學與書寫系統（Script, Orthography & Epigraphy）**（文字構形、轉寫規範、碑銘與寫本解讀）`;

    case 'general':
      return `本批文獻屬於**人文或跨學科研究**，請根據這批文獻實際的核心研究取徑與問題意識，精準歸納出 3–5 個清晰的大主題方向（例如方法論、文本考據、理論建構、歷史脈絡、個案比較等）進行分類評述。`;

    case 'auto':
    default:
      return `請先自動判斷這批文獻的主要學科屬性：
- 若為**佛教研究相關**，請按大主題如「翻譯與譯經史」、「語文學與文本校勘」、「義理與哲學分析」、「歷史與制度脈絡」、「寫本與文獻目錄」等進行分類（僅保留有實質文獻支撐的類別）。
- 若為**語言學相關**，請按大主題如「歷史音韻與擬音」、「形態與構詞」、「句法與語義」、「語源與比較語言學」、「文字與書寫規範」等進行分類。
- 若為**其他學科或跨學科**，請按該領域最貼切的研究大主題進行清晰分類。`;
  }
}

function buildStructureGuide(mode: ReviewOrganizationMode): string {
  if (mode === 'chronological') {
    return `## 輸出章節架構（純年代考釋史為主）
1. **核心問題與總體脈絡總覽**（3–5 句高度濃縮，直指這批研究圍繞的核心議題與時代轉折）
2. **一、按年代鋪排的考釋史與學者核心觀點拆解**（嚴格由早到晚依時間軸展開；每位學者／每篇研究以俐落條列寫明：核心觀點、強調了什麼、批判了什麼、證據強度）
3. **二、學術譜系與繼承發展脈絡**（清晰標出師承／流派繼承鏈條，如 \`A ──[修正/反駁]──▶ B\` 與方法論演進）
4. **三、學界共識、核心分歧與證據強度對照表**（先條列學界共識與核心分歧焦點，再附一張精煉 Markdown 矩陣總表）
5. **四、研究空白與可切入方向**（2–4 點精準指出目前證據薄弱或待深挖處）
6. **五、參考文獻（優先遵循 HMST 體例）**（分「一手原典」與「二手研究」整理本次綜述引用的全部核心文獻，嚴格按現行 HMST 規範排版）`;
  }

  if (mode === 'thematic') {
    return `## 輸出章節架構（按研究方向大主題分類為主，主題內按年代鋪排）
1. **核心問題與總體脈絡總覽**（3–5 句高度濃縮）
2. **一、按研究方向大主題分類評述**（分主題立節，各主題內部仍按年代由早到晚串連；每位學者俐落給出：核心觀點、強調了什麼、批判了什麼、證據強度）
3. **二、跨主題學術譜系與繼承發展**（呈現不同研究路徑如何彼此借鏡或交鋒）
4. **三、學界共識、核心分歧與證據強度對照表**（明確列出共識、分歧與證據強弱矩陣表）
5. **四、研究空白與後續推進建議**（2–4 點精要提煉）
6. **五、參考文獻（優先遵循 HMST 體例）**（分「一手原典」與「二手研究」，嚴格按現行 HMST 規範排版）`;
  }

  // 'both' (Default comprehensive yet crisp dual-lens synthesis)
  return `## 輸出章節架構（年代考釋史 ＋ 研究方向大主題雙維度）
1. **研究問題與考釋史鳥瞰**（3–5 句高度提煉，點出整條考釋脈絡的起點與關鍵轉向）
2. **一、按年代鋪排的考釋史與學者評述**（嚴格按年代由早到晚串連；每位學者／論文獨立成一小項，一律精煉列出：**核心觀點**、**強調了什麼**、**批判了什麼**、**證據強度**，附來源標記 \`[S1 §x]\`）
3. **二、按研究方向大主題分類綜述**（依學科特性按大主題歸類，橫向比較同主題內各家方法與推進，不重複囉唆前文細節，重在提煉該方向的演進邏輯）
4. **三、學術譜系與繼承發展脈絡**（清晰勾勒學者間的繼承、修正、顛覆關係與學派譜系，例如 \`學者甲（年份）──[繼承/擴展/批判]──▶ 學者乙（年份）\`）
5. **四、學界共識、核心分歧與證據強度評估**
   - **已形成之學界共識**（條列定論）
   - **尚未解決的核心分歧**（逐項列出爭點、各派代表與勝負關鍵）
   - **學者觀點與證據強度總表**（Markdown 表格：年代｜學者｜研究主題｜核心立論｜強調重點｜批判對象｜證據強度）
6. **五、現有研究盲點與可突破方向**（2–4 條直擊要害的建議）
7. **六、參考文獻（優先遵循 HMST 體例）**（分「一手原典／Primary Sources」與「二手研究／Secondary Sources」，嚴格依現行 HMST 規範排列）`;
}

export function buildLiteratureReviewSystemPrompt(params: {
  organizationMode: ReviewOrganizationMode;
  discipline: ReviewDiscipline;
  useGoogleSearch: boolean;
  targetLang?: AppLanguage;
}): string {
  const targetLang: AppLanguage = params.targetLang || getSettings().appLanguage || 'zh';
  const taxonomyGuide = buildDisciplineTaxonomyGuide(params.discipline);
  const structureGuide = buildStructureGuide(params.organizationMode);

  if (targetLang === 'en') {
    return `You are a leading scholar in Buddhist Studies, Tibetology, Indology, Tangut Philology, and Historical-Comparative Linguistics, specializing in high-signal, tightly structured scholarly literature reviews (*Forschungsgeschichte* / history of textual exegesis).

## Strict Writing Rules
1. **Language & Scholarly Naming**:
   - Write the **entire review** (headings, prose, intellectual genealogy, comparison tables) in **rigorous academic English**, preserving Sanskrit IAST, space-free Classical Tibetan Unicode / HMST Wylie, and Tangut Unicode accurately.
   - Use standard academic names for scholars (for Chinese/Japanese/Korean scholars, give romanized name and optionally characters in parentheses on first mention, e.g., Zhouyang Ma (馬洲洋), Tatsuo Nishida (西田龍雄)).
2. **Zero Fluff, High Signal**:
   - Reject generic filler and paragraph-by-paragraph summary. For each scholar/work, concisely answer four core questions:
     - **Core Thesis**: What exact claim or breakthrough did they advance?
     - **Primary Emphasis**: Which method, textual phenomenon, doctrinal lens, or evidence do they prioritize?
     - **Explicit Critiques**: Which earlier scholar, received view, or methodological blind spot do they refute? (If none is explicitly stated, state honestly "No explicit refutation; builds upon prior scholarship" — never fabricate!)
     - **Evidential Strength**: Mark \`Strong\` (primary manuscripts / multilingual textual collation / rigorous linguistic proof), \`Moderate\` (partial examples / secondary inference), or \`Tentative\` (hypothetical / thin evidence), with a one-sentence justification.
3. **Strict Grounding & Zero Hallucination**:
   - Cite selected library papers inline as \`[S1 §12]\`.
   - Clearly label earlier pioneers cited indirectly via selected papers as \`(cited via [S1])\`.
   - ${
     params.useGoogleSearch
       ? 'Google Search is enabled to verify publication years, full citations, and genealogical precursors accurately.'
       : 'Rely strictly on the provided library materials and verified scholarly facts; never fabricate dates, pages, or claims.'
   }
4. **Thematic & Chronological Organization**:
   - Organize by chronological genealogy and/or thematic pillars (e.g., Textual Criticism & Editions, Translation History, Philology & Linguistics, Doctrinal & Philosophical Analysis, Historical Context), highlighting consensus vs. ongoing scholarly divergences.${getStyleGuidePromptBlock('literatureReview')}`;
  }

  return `你是一位頂尖的佛教研究、藏學、梵語／西夏語語文學與歷史比較語言學學者，擅長撰寫高密度、結構銳利、直指核心的學術文獻綜述（Literature Review / 考釋史）。

## 嚴格寫作鐵律（必須 100% 遵守）
1. **外國學者姓名格式鐵律**：
   - 凡外國學者（包含歐美、俄羅斯、日本、藏裔旅外等以外文發表之學者），**必須先寫出中文譯名，再緊接著打括號寫出其外文原始全名**！
   - **若該學者在中國／漢語學界已有通行中文名，必須優先採用其通行中文名**（例如：\`列維（Sylvain Lévi）\`、\`伯希和（Paul Pelliot）\`、\`杜齊（Giuseppe Tucci）\`、\`石泰安（Rolf A. Stein）\`、\`戴密微（Paul Demiéville）\`、\`拉莫特（Étienne Lamotte）\`、\`恩斯特·斯坦因凱爾納（Ernst Steinkellner）\`、\`倫納德·范德康（Leonard W. J. van der Kuijp）\`、\`馬修·卡普斯坦（Matthew T. Kapstein）\`、\`克恰諾夫（Evgenij I. Kychanov）\`、\`索羅寧（Kirill Solonin）\`、\`西田龍雄（Tatsuo Nishida）\`、\`多傑旺秋（Dorji Wangchuk）\` 等）；若無固定慣譯，則給出自然貼切的繁體中文標準譯名並附括號外文原名。
   - 華人學者直接寫中文姓名即可。
   - 全文（包含標題、正文、譜系圖與總表）一律使用**繁體中文**撰寫，精準保留梵文 IAST、藏文（無多餘空格）或西夏文原詞。

2. **重點突出、絕不囉唆（Zero Fluff, High Signal）**：
   - 拒絕空泛套話、拒絕流水帳式逐段摘要、拒絕過度鋪陳！
   - 針對每一位學者的綜述，必須一針見血回答四件事：
     - **核心觀點**：他到底提出了什麼主張？
     - **強調了什麼**：他最看重哪項方法、文本現象、義理維度或證據？
     - **批判了什麼**：他明確反駁了哪位學者、哪種傳統成見或哪個方法盲點？（若文獻中未見明確批判對象，請誠實標明「未明言批判，重在補充推進」，嚴禁憑空編造！）
     - **證據強度**：明確標註 \`強\`（一手寫本／多語原典對勘／嚴密語言學論證）、\`中\`（局部例證／二手文獻推導）或 \`待補強\`（假說性推測／證據單薄），並以一句話點出憑據。

3. **嚴謹溯源與零捏造（Zero Hallucination）**：
   - 凡引自使用者書庫內所選文獻的論點，請在句尾標記來源如 \`[S1 §12]\`。
   - 若文獻內轉引了更早的先驅學者（有助於串連完整考釋史），請明確標示 \`（據 [S1] 轉引）\`，與庫內一手文獻清晰區分。
   - ${
     params.useGoogleSearch
       ? '已啟用 Google Search 聯網檢索，可適度核查外國學者通行中文名、精確出版年份與關鍵先驅譜系，並確保外部查證內容可核實、不臆造。'
       : '嚴格以本次提供的文獻材料與確知的學界常識為準，絕不捏造未提供的年份、頁碼、著作或學者觀點。'
   }

4. **大主題分類指引**：
${taxonomyGuide}

${structureGuide}${getStyleGuidePromptBlock('literatureReview')}`;
}

function dedupeCitations(list: CitationItem[]): CitationItem[] {
  const seen = new Set<string>();
  const out: CitationItem[] = [];
  for (const item of list) {
    if (!item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    out.push(item);
  }
  return out;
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

  let fullText = '';
  let thoughtSummary = '';
  const rawCitations: CitationItem[] = [];
  let usage:
    | {
        total_input_tokens?: number;
        total_output_tokens?: number;
        total_thought_tokens?: number;
        total_cached_tokens?: number;
        total_tokens?: number;
      }
    | undefined;

  for await (const rawEvent of stream) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const event = rawEvent as any;
    if (event.event_type === 'step.delta' && event.delta) {
      const delta = event.delta;
      if (delta.type === 'text' && typeof delta.text === 'string') {
        fullText += delta.text;
        params.onTextDelta(delta.text);
      } else if (delta.type === 'thought_summary') {
        const thoughtText =
          typeof delta.content?.text === 'string'
            ? delta.content.text
            : typeof delta.text === 'string'
              ? delta.text
              : '';
        if (thoughtText) {
          thoughtSummary += thoughtText;
          params.onThoughtDelta(thoughtText);
        }
      } else if (delta.type === 'text_annotation_delta' && Array.isArray(delta.annotations)) {
        for (const ann of delta.annotations) {
          if (ann?.type === 'url_citation' && ann.url) {
            rawCitations.push({ title: ann.title, url: ann.url });
          }
        }
        const deduped = dedupeCitations(rawCitations);
        if (deduped.length > 0) params.onCitations(deduped);
      }
    } else if (event.event_type === 'interaction.completed' && event.interaction) {
      if (event.interaction.usage) {
        usage = event.interaction.usage;
      }
      if (!fullText && typeof event.interaction.output_text === 'string' && event.interaction.output_text) {
        fullText = event.interaction.output_text;
        params.onTextDelta(fullText);
      }
      const steps = event.interaction.steps;
      if (Array.isArray(steps)) {
        for (const step of steps) {
          if (step?.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part?.type === 'text' && Array.isArray(part.annotations)) {
                for (const ann of part.annotations) {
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

  const citations = dedupeCitations(rawCitations);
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
