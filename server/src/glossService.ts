import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { resolveApiKey } from './storage.js';
import { recordUsage } from './usageService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

export type GlossLang = 'auto' | 'tibetan' | 'sanskrit' | 'tangut';

export interface GlossCapabilities {
  vakbodAvailable: boolean;
  hasDharmamitraOcr: boolean;
  hasTangutOcr: boolean;
  hasTangutLocalDb: boolean;
}

export interface GlossPreprocessResult {
  script: string;
  normalized: string;
  transliteration: string;
  tangutHints?: string;
  usedVakbod: boolean;
}

export interface LeipzigSentence {
  num?: string;
  ex: string;
  tokens: Array<{ gla: string; glb: string; glc: string }>;
  ft: string;
}

export interface LeipzigGlossResult {
  markdown: string;
  sentences: LeipzigSentence[];
  syntaxNote?: string;
  detectedScript: string;
  tokenUsage: {
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
    totalTokens: number;
  };
}

function findVakbodRoot(): string | null {
  const candidates = [
    process.env.VAKBOD_DIR?.trim(),
    path.resolve(PROJECT_ROOT, '../sanskrit-tibetan-pipeline'),
  ].filter((p): p is string => Boolean(p));

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'src', 'translit.py'))) {
      return dir;
    }
  }
  return null;
}

function findVakbodPython(vakbodRoot: string): string {
  const venvPy = path.join(vakbodRoot, '.venv', 'bin', 'python3');
  if (fs.existsSync(venvPy)) return venvPy;
  return 'python3';
}

function runPythonJson<T>(
  pythonBin: string,
  cwd: string,
  script: string,
  args: string[] = [],
  timeoutMs = 180_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    execFile(
      pythonBin,
      ['-c', script, ...args],
      {
        cwd,
        timeout: timeoutMs,
        maxBuffer: 20 * 1024 * 1024,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
      },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message || 'VākBod Python 腳本執行失敗。'));
          return;
        }
        const trimmed = stdout.trim();
        const lastLine = trimmed.split('\n').filter(Boolean).pop() || '';
        try {
          resolve(JSON.parse(lastLine) as T);
        } catch {
          try {
            resolve(JSON.parse(trimmed) as T);
          } catch {
            reject(new Error(`無法解析 VākBod 回傳資料：${trimmed.slice(0, 200)}`));
          }
        }
      },
    );
  });
}

export function getGlossCapabilities(): GlossCapabilities {
  const root = findVakbodRoot();
  if (!root) {
    return {
      vakbodAvailable: false,
      hasDharmamitraOcr: false,
      hasTangutOcr: false,
      hasTangutLocalDb: false,
    };
  }
  const hasVenv = fs.existsSync(path.join(root, '.venv', 'bin', 'python3'));
  const hasOcrDm = fs.existsSync(path.join(root, 'src', 'ocr_dharmamitra.py'));
  const hasOcrTgt = fs.existsSync(path.join(root, 'src', 'ocr_tangut.py'));
  const hasTangutDb =
    fs.existsSync(path.join(root, 'data', 'tangut', 'pronunciation_20250507.tsv')) &&
    fs.existsSync(path.join(root, 'data', 'tangut', 'tgt_data.db'));

  return {
    vakbodAvailable: true,
    hasDharmamitraOcr: hasVenv && hasOcrDm,
    hasTangutOcr: hasOcrTgt,
    hasTangutLocalDb: hasTangutDb,
  };
}

/**
 * Strips stray ASCII spaces inside Tibetan Unicode words while keeping spaces after shad (། / ༎).
 */
export function normalizeTibetanUnicodeSpacing(text: string): string {
  // Remove spaces between Tibetan letters / tsheg (keep space after ། U+0F0D, ༎ U+0F0E, ༏ U+0F0F)
  return text.replace(/([\u0F00-\u0F0C\u0F10-\u0FFF])[ \t]+([\u0F00-\u0FFF])/g, '$1$2');
}

function detectScriptJs(text: string): string {
  if (/[\u{17000}-\u{187FF}\u{18800}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(text)) {
    return 'tangut';
  }
  if (/[\u0F00-\u0FFF]/.test(text)) return 'tibetan_unicode';
  if (/[\u0900-\u097F]/.test(text)) return 'sanskrit_deva';
  if (/[āīūṛṝḷṃḥśṣṇṭḍñṅ]/i.test(text)) return 'sanskrit_iast';
  return 'mixed';
}

/**
 * Zero-token local preprocessing calling VākBod's `translit.py` and offline `tangut.py` DB.
 * NEVER calls any DharmaMitra dictionary/tagging/translate API!
 */
export async function preprocessWithVakbod(
  rawText: string,
  lang: GlossLang = 'auto',
): Promise<GlossPreprocessResult> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { script: 'unknown', normalized: '', transliteration: '', usedVakbod: false };
  }

  const root = findVakbodRoot();
  if (!root) {
    const script = lang === 'auto' ? detectScriptJs(trimmed) : lang;
    return {
      script,
      normalized: script.startsWith('tibetan') ? normalizeTibetanUnicodeSpacing(trimmed) : trimmed,
      transliteration: '',
      usedVakbod: false,
    };
  }

  const pythonBin = findVakbodPython(root);
  const pyScript = `
import json, sys
from src.translit import detect_script, devanagari_to_iast, iast_to_devanagari, normalize_tibetan_spacing, tibetan_to_wylie, wylie_to_tibetan

text = sys.argv[1]
lang = sys.argv[2]
script = detect_script(text)

normalized = text
translit = ""
tangut_hints = ""

if lang == "tangut" or script == "tangut":
    script = "tangut"
    try:
        from src.tangut import get_tangut_db
        tdb = get_tangut_db()
        ann = tdb.segment_and_annotate(text, system="GX")
        normalized = ann.get("ex") or text
        translit = ann.get("glb") or ""
        toks = ann.get("tokens") or []
        hint_parts = []
        for t in toks[:60]:
            form = t.get("form", "")
            gx = t.get("gx", "")
            ghc = t.get("ghc", "")
            zh = t.get("zh", "")
            en = t.get("en", "")
            meaning = zh or en
            pron = gx or ghc
            if form:
                hint_parts.append(f"{form}={pron}({meaning[:24]})" if meaning else f"{form}={pron}")
        tangut_hints = " | ".join(hint_parts)
    except Exception:
        normalized = text
elif lang == "tibetan" or script in ("tibetan_unicode", "tibetan_wylie"):
    has_tib_chars = any("\\u0F00" <= ch <= "\\u0FFF" for ch in text)
    if script == "tibetan_wylie" or not has_tib_chars:
        normalized = wylie_to_tibetan(text, keep_word_spaces=False)
        translit = text
        script = "tibetan_unicode"
    else:
        normalized = normalize_tibetan_spacing(text)
        translit = tibetan_to_wylie(normalized, multi_syllable_sep="-")
        script = "tibetan_unicode"
elif lang == "sanskrit" or script in ("sanskrit_deva", "sanskrit_iast"):
    has_deva_chars = any("\\u0900" <= ch <= "\\u097F" for ch in text)
    if has_deva_chars:
        normalized = text
        translit = devanagari_to_iast(text)
        script = "sanskrit_deva"
    else:
        normalized = iast_to_devanagari(text)
        translit = text
        script = "sanskrit_deva"

print(json.dumps({
    "script": script,
    "normalized": normalized,
    "transliteration": translit,
    "tangutHints": tangut_hints,
    "usedVakbod": True
}, ensure_ascii=False))
`;

  try {
    return await runPythonJson<GlossPreprocessResult>(pythonBin, root, pyScript, [trimmed, lang], 15_000);
  } catch {
    const script = lang === 'auto' ? detectScriptJs(trimmed) : lang;
    return {
      script,
      normalized: script.startsWith('tibetan') ? normalizeTibetanUnicodeSpacing(trimmed) : trimmed,
      transliteration: '',
      usedVakbod: false,
    };
  }
}

/**
 * OCR-ONLY bridge to sibling VākBod project:
 * - Sanskrit / Tibetan -> DharmaMitra OCR ONLY (MITRA Surya / MITRA BDRC / 自動), NO dictionary/tagging API calls!
 * - Tangut -> FlagRain Tangut OCR (https://ocr.flagrain.cn/)
 */
export async function runVakbodOcrOnly(params: {
  buffer: Buffer;
  filename: string;
  lang: GlossLang;
}): Promise<{
  text: string;
  engine: string;
  lang: GlossLang;
  uncertainCount?: number;
}> {
  const root = findVakbodRoot();
  if (!root) {
    throw new Error(
      '找不到隔壁的 VākBod (sanskrit-tibetan-pipeline) 目錄，無法執行本機 OCR。請確認 VākBod 位於同層工作目錄或設定 VAKBOD_DIR。',
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-ocr-'));
  const safeName = path.basename(params.filename).replace(/[^\w.\-\u4e00-\u9fff]/g, '_') || 'upload.png';
  const inputPath = path.join(tmpDir, safeName);
  const outDir = path.join(tmpDir, 'out');
  fs.writeFileSync(inputPath, params.buffer);

  const pythonBin = findVakbodPython(root);

  try {
    if (params.lang === 'tangut') {
      const pyScript = `
import json, sys
from pathlib import Path
from src.ocr_tangut import run_flagrain_tangut_ocr

res = run_flagrain_tangut_ocr(Path(sys.argv[1]), Path(sys.argv[2]))
print(json.dumps({
    "text": res.get("text", ""),
    "engine": "FlagRain 西夏文 OCR (VākBod)",
    "uncertainCount": len(res.get("uncertain_chars", []))
}, ensure_ascii=False))
`;
      const res = await runPythonJson<{ text: string; engine: string; uncertainCount?: number }>(
        pythonBin,
        root,
        pyScript,
        [inputPath, outDir],
        240_000,
      );
      return {
        text: res.text.trim(),
        engine: res.engine,
        lang: 'tangut',
        uncertainCount: res.uncertainCount,
      };
    }

    // Sanskrit / Tibetan / Auto -> DharmaMitra OCR ONLY (no tagging/translate/dictionary queries!)
    const pyScript = `
import json, sys
from pathlib import Path
from src.ocr_dharmamitra import run_dharmamitra_ocr

lang = sys.argv[3]
chunks = run_dharmamitra_ocr(
    Path(sys.argv[1]),
    Path(sys.argv[2]),
    lang=lang,
    deva_to_iast=False,
    tib_to_wylie=False,
    chunk_pages=15,
    headless=True,
)
combined = "\\n\\n".join(c.text.strip() for c in chunks if c.text and c.text.strip())
model_used = chunks[0].model if chunks else lang
print(json.dumps({
    "text": combined,
    "engine": f"DharmaMitra OCR · {model_used} (純 OCR 模式)"
}, ensure_ascii=False))
`;
    const res = await runPythonJson<{ text: string; engine: string }>(
      pythonBin,
      root,
      pyScript,
      [inputPath, outDir, params.lang],
      300_000,
    );
    return {
      text: res.text.trim(),
      engine: res.engine,
      lang: params.lang,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

const LEIPZIG_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sentences: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          num: { type: 'string' },
          ex: { type: 'string' },
          tokens: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                gla: { type: 'string' },
                glb: { type: 'string' },
                glc: { type: 'string' },
              },
              required: ['gla', 'glb', 'glc'],
            },
          },
          ft: { type: 'string' },
        },
        required: ['ex', 'tokens', 'ft'],
      },
    },
    syntaxNote: { type: 'string' },
  },
  required: ['sentences'],
};

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    output_text?: string;
    outputs?: Array<{ type?: string; text?: string; content?: string }>;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  if (Array.isArray(obj.outputs)) {
    return obj.outputs
      .map((o) => (typeof o?.text === 'string' ? o.text : typeof o?.content === 'string' ? o.content : ''))
      .filter(Boolean)
      .join('\n')
      .trim();
  }
  return '';
}

function cleanSingleToken(raw: string): string {
  return raw.replace(/\s+/g, '-').trim();
}

export function compileLeipzigSentencesToMarkdown(
  sentences: LeipzigSentence[],
  syntaxNote?: string,
): string {
  const blocks: string[] = [];

  for (const s of sentences) {
    if (!s.tokens || s.tokens.length === 0) continue;

    // Normalize Tibetan \ex so there are zero interior ASCII spaces inside Tibetan words
    const hasTibetan = /[\u0F00-\u0FFF]/.test(s.ex);
    const cleanEx = (hasTibetan ? normalizeTibetanUnicodeSpacing(s.ex) : s.ex).trim();
    const glaLine = s.tokens.map((t) => cleanSingleToken(t.gla)).join(' ');
    const glbLine = s.tokens.map((t) => cleanSingleToken(t.glb)).join(' ');
    const glcLine = s.tokens
      .map((t) => `[${t.glc.replace(/[\[\]]/g, '').replace(/\s+/g, ' ').trim()}]`)
      .join(' ');
    // Strictly forbid `**` in \ft
    const cleanFt = s.ft.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();

    const lines = [
      '```gloss',
      ...(s.num?.trim() ? [`\\num ${s.num.trim()}`] : []),
      `\\ex ${cleanEx}`,
      `\\gla ${glaLine}`,
      `\\glb ${glbLine}`,
      `\\glc ${glcLine}`,
      `\\ft ${cleanFt}`,
      '```',
    ];
    blocks.push(lines.join('\n'));
  }

  let out = blocks.join('\n\n');
  if (syntaxNote?.trim()) {
    out += `\n\n${syntaxNote.trim()}`;
  }
  return out;
}

/**
 * Low-token Gemini Leipzig Interlinear Gloss generator:
 * - Zero DharmaMitra dictionary/tagging queries!
 * - Uses zero-token local VākBod transliteration & offline Tangut GX/GHC hints
 * - Uses gemini-4-hydrogen (or flash-lite) with thinking_level='minimal' and strict JSON tuple schema
 *   so token usage is minimal AND 1-to-1 alignment across \gla/\glb/\glc is guaranteed by construction.
 */
export async function generateLeipzigGloss(params: {
  text: string;
  lang?: GlossLang;
  model?: string;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
  label?: string;
}): Promise<LeipzigGlossResult> {
  const raw = params.text.trim();
  if (!raw) {
    throw new Error('請提供需要進行萊比錫語法標註的梵語、藏語或西夏語文本。');
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('尚未設定 Gemini API Key。請先點擊右上角「設定」填入您的 Gemini API Key。');
  }

  // Zero-token local preprocessing via VākBod (translit.py & offline tangut.py DB)
  const pre = await preprocessWithVakbod(raw, params.lang || 'auto');
  const model = params.model || 'gemini-4-hydrogen';

  const systemInstruction = `你是專精梵語、古典藏語與西夏語的語言學家，嚴格遵循萊比錫語法標註規則（Leipzig Glossing Rules）進行省 Token、高精度逐詞語法標註。

核心規範：
1. 若輸入是學術論文段落（含英文/中文夾雜原典引句），僅提取其中的梵語、古典藏語或西夏語例句／短語進行逐詞標註；若整段皆為原典，則逐句完整標註，絕不遺漏任何詞句。
2. 每個詞項以 { "gla": 原文分詞, "glb": 轉寫或擬音, "glc": 萊比錫語法標註 } 三元組輸出，確保 1 對 1 精確對齊：
   - 藏語：ex 用無多餘空格的藏文 Unicode；gla 按語法詞切分（如 རབ་ཏུ་བྱུང་བའི་、ཆོས་、ནི་、བདུད་、ཀྱི་）；glb 用 EWTS Wylie 轉寫，**多音節詞內用 \`-\` 連接**（如 \`rab-tu-byung-ba'i\`、\`med-par\`、\`bla-na-med-pa'i\`），句末 shad 標 \`/\`。
   - 梵語：ex 與 gla 用天城文（Devanagari）；glb 用 IAST，複合詞以 \`-\` 連接，\`।\` 轉 \`/\`。
   - 西夏語：ex 與 gla 用西夏文 Unicode；glb 用龔勳 GX2024.11（或 GHC）擬音，多字詞用 \`-\` 連接。
3. glc 嚴格採萊比錫風格：實詞給繁體中文（可簡附關鍵原詞如 \`出家(pra-vraj)-GEN\`、\`Māra.天魔\`），語法標記用標準縮寫（如 \`-GEN\`, \`-TOP\`, \`-ERG\`, \`-LOC\`, \`-ABL\`, \`-ALL\`, \`-TERM\`, \`-NP\`, \`-CAUS\`, \`-AUX\`, \`-SFP\`, \`-COORD\`, \`-NegP\`, \`-IMP\`, \`-NOM\`, \`-ACC\`, \`-INST\`, \`-PPP\`, \`-3SG.PRS.ACT\` 等），簡明精準，不寫冗長句子。
4. ft 提供流暢忠實的繁體中文翻譯（可加括號直譯如 \`(lit. ...)\`），嚴禁出現 \`**\` 符號。
5. ${
    params.includeSyntaxNote
      ? 'syntaxNote 請用 2–3 句繁體中文精煉點出主謂結構與關鍵形態語法（勿冗長）。'
      : 'syntaxNote 留空字串 "" 以節省 token。'
  }
6. 嚴格輸出 JSON 物件（無多餘前後綴文字）。`;

  const hintLines: string[] = [];
  if (pre.normalized && pre.normalized !== raw) {
    hintLines.push(`【本機正規化原文】\n${pre.normalized}`);
  }
  if (pre.transliteration) {
    hintLines.push(`【本機轉寫／擬音參考（零 Token 生成）】\n${pre.transliteration}`);
  }
  if (pre.tangutHints) {
    hintLines.push(`【本機西夏文詞典與 GX 擬音參考】\n${pre.tangutHints}`);
  }
  if (typeof params.exampleStartNum === 'number') {
    hintLines.push(`【例句起始編號】從 (${params.exampleStartNum}) 開始（若原文已有編號則保留原編號）。`);
  }

  const userPrompt = [
    `【待標註文本（偵測文字系統：${pre.script}）】\n${raw}`,
    ...hintLines,
    '請輸出精簡精準的萊比錫逐詞標註 JSON。',
  ].join('\n\n');

  const ai = new GoogleGenAI({ apiKey });

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: userPrompt,
    response_format: {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: LEIPZIG_RESPONSE_SCHEMA,
    },
    generation_config: {
      thinking_level: 'minimal',
      temperature: 0.15,
      max_output_tokens: 4096,
    },
  });

  const usage = interaction.usage;
  recordUsage({
    feature: 'leipzig_gloss',
    model,
    usage,
    label: params.label || `萊比錫標註 (${pre.script})`,
  });

  const rawJsonText = extractInteractionText(interaction);
  const fenced = rawJsonText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : rawJsonText).trim();

  let parsed: { sentences?: LeipzigSentence[]; syntaxNote?: string };
  try {
    parsed = JSON.parse(candidate) as { sentences?: LeipzigSentence[]; syntaxNote?: string };
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      parsed = JSON.parse(candidate.slice(start, end + 1)) as {
        sentences?: LeipzigSentence[];
        syntaxNote?: string;
      };
    } else {
      throw new Error('Gemini 回傳的萊比錫標註 JSON 格式異常，請重試。');
    }
  }

  const sentences: LeipzigSentence[] = (parsed.sentences || [])
    .filter((s) => s && typeof s.ex === 'string' && Array.isArray(s.tokens) && s.tokens.length > 0)
    .map((s) => ({
      num: typeof s.num === 'string' && s.num.trim() ? s.num.trim() : undefined,
      ex: /[\u0F00-\u0FFF]/.test(s.ex) ? normalizeTibetanUnicodeSpacing(s.ex) : s.ex.trim(),
      tokens: s.tokens
        .filter((t) => t && (t.gla || t.glb || t.glc))
        .map((t) => ({
          gla: String(t.gla || '').trim(),
          glb: String(t.glb || '').trim(),
          glc: String(t.glc || '').trim(),
        })),
      ft: String(s.ft || '').replace(/\*\*/g, '').trim(),
    }));

  if (sentences.length === 0) {
    throw new Error('未在文本中偵測到可標註的梵語、藏語或西夏語例句。');
  }

  const syntaxNote = params.includeSyntaxNote && parsed.syntaxNote ? parsed.syntaxNote.trim() : undefined;
  const markdown = compileLeipzigSentencesToMarkdown(sentences, syntaxNote);

  return {
    markdown,
    sentences,
    syntaxNote,
    detectedScript: pre.script,
    tokenUsage: {
      inputTokens: usage?.total_input_tokens || 0,
      outputTokens: usage?.total_output_tokens || 0,
      thoughtTokens: usage?.total_thought_tokens || 0,
      totalTokens: usage?.total_tokens || 0,
    },
  };
}
