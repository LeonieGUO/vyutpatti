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

function isLikelyTibetanWylie(text: string): boolean {
  if (/[\u0F00-\u0FFF\u0900-\u097F\u{17000}-\u{18AFF}]/u.test(text)) return false;
  // Strip optional leading page/folio reference like "P. 151:" or "fol. 12a:"
  const body = text.replace(/^(?:pp?\.|fols?\.?)\s*\d+[a-z\d–-]*\s*[:.]?\s*/i, '').trim();
  const hits = body.match(
    /\b(?:rgya|brtson|'grus|seng|tshur|gser|rgyal|gtad|spyan|'dren|gnyer|khums|rgyus|snyan|gsol|zhal|dka'|bsdos|srog|btang|byon|thugs|btags|'drongs|thabs|dgos|gsung|bzhugs|bshad|bsgom|rnam|sangs|rgyas|chos|bdud|'khor|dge|sdig|bsod|nams|kyi|gyi|gyis|kyis|nas|las|dang|pa'i|ba'i|po'i|bo'i|pas|bas|lo|tstsha|jo|bo|bla|ma|dgon|lha|btsun|zhus|bdog)\b/gi,
  );
  return (hits?.length || 0) >= 4;
}

function detectScriptJs(text: string): string {
  if (/[\u{17000}-\u{187FF}\u{18800}-\u{18AFF}\u{18D00}-\u{18D7F}]/u.test(text)) {
    return 'tangut';
  }
  if (/[\u0F00-\u0FFF]/.test(text)) return 'tibetan_unicode';
  if (/[\u0900-\u097F]/.test(text)) return 'sanskrit_deva';
  if (isLikelyTibetanWylie(text)) return 'tibetan_wylie';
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
import json, re, sys
from src.translit import detect_script, devanagari_to_iast, iast_to_devanagari, normalize_tibetan_spacing, tibetan_to_wylie, wylie_to_tibetan

text = sys.argv[1]
lang = sys.argv[2]
# Strip leading editorial page prefix like "P. 151:" / "fol. 12a:" before script detection & conversion
cleaned_text = re.sub(r"^(?:pp?\\.|fols?\\.?)\\s*\\d+[a-z\\d–-]*\\s*[:.]?\\s*", "", text.strip(), flags=re.I)
script = detect_script(cleaned_text)

# Robust fallback detector for Tibetan Wylie passages (even with occasional IAST like pa ṇḍi ta)
wylie_markers = re.findall(
    r"\\b(?:rgya|brtson|'grus|seng|tshur|gser|rgyal|gtad|spyan|'dren|gnyer|khums|rgyus|snyan|gsol|zhal|dka'|bsdos|srog|btang|byon|thugs|btags|'drongs|thabs|dgos|gsung|bzhugs|bshad|bsgom|rnam|sangs|rgyas|chos|bdud|'khor|dge|sdig|bsod|nams|kyi|gyi|gyis|kyis|nas|las|dang|pa'i|ba'i|po'i|bo'i|pas|bas|lo|tstsha|jo|bo|bla|ma|lha|btsun|zhus|bdog)\\b",
    cleaned_text,
    flags=re.I,
)
if script not in ("tangut", "tibetan_unicode", "sanskrit_deva") and len(wylie_markers) >= 4:
    script = "tibetan_wylie"

normalized = cleaned_text
translit = ""
tangut_hints = ""

if lang == "tangut" or script == "tangut":
    script = "tangut"
    try:
        from src.tangut import get_tangut_db
        tdb = get_tangut_db()
        ann = tdb.segment_and_annotate(cleaned_text, system="GX")
        normalized = ann.get("ex") or cleaned_text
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
        normalized = cleaned_text
elif lang == "tibetan" or script in ("tibetan_unicode", "tibetan_wylie"):
    has_tib_chars = any("\\u0F00" <= ch <= "\\u0FFF" for ch in cleaned_text)
    if script == "tibetan_wylie" or not has_tib_chars:
        # Normalize curly apostrophes & Sanskrit loanword stacks in Wylie so Unicode output is 100% orthographic
        wylie_prep = cleaned_text.replace("\\u2019", "'").replace("\\u2018", "'")
        wylie_prep = re.sub(r"\\btstsha\\b", "ts+tsha", wylie_prep)
        wylie_prep = re.sub(r"pa\\s*ṇḍi\\s*ta", "__PANDITA__", wylie_prep, flags=re.I)
        normalized = wylie_to_tibetan(wylie_prep, keep_word_spaces=False)
        normalized = normalized.replace("__PANDITA__", "པཎྜི་ཏ")
        translit = cleaned_text
        script = "tibetan_unicode"
    else:
        normalized = normalize_tibetan_spacing(cleaned_text)
        translit = tibetan_to_wylie(normalized, multi_syllable_sep="-")
        script = "tibetan_unicode"
elif lang == "sanskrit" or script in ("sanskrit_deva", "sanskrit_iast"):
    has_deva_chars = any("\\u0900" <= ch <= "\\u097F" for ch in cleaned_text)
    if has_deva_chars:
        normalized = cleaned_text
        translit = devanagari_to_iast(cleaned_text)
        script = "sanskrit_deva"
    else:
        normalized = iast_to_devanagari(cleaned_text)
        translit = cleaned_text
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
    return await runPythonJson<GlossPreprocessResult>(pythonBin, root, pyScript, [trimmed, lang], 3_500);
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

function parseGlcLineServer(raw: string): string[] {
  const cleaned = raw.replace(/\u00a0/g, ' ').trim();
  if (!cleaned) return [];
  const items: string[] = [];
  let i = 0;
  const n = cleaned.length;
  while (i < n) {
    while (i < n && /\s/.test(cleaned[i])) i += 1;
    if (i >= n) break;
    if (cleaned[i] === '[') {
      let depth = 1;
      const start = i + 1;
      i += 1;
      while (i < n && depth > 0) {
        if (cleaned[i] === '[') depth += 1;
        else if (cleaned[i] === ']') depth -= 1;
        i += 1;
      }
      const inside = depth === 0 ? cleaned.slice(start, i - 1).trim() : cleaned.slice(start).trim();
      if (inside) items.push(inside);
    } else {
      const start = i;
      while (i < n && !/\s/.test(cleaned[i])) i += 1;
      const tok = cleaned.slice(start, i).trim();
      if (tok) items.push(tok);
    }
  }
  return items;
}

/**
 * Parses direct ```gloss blocks (or raw \ex / \gla / \glb / \glc / \ft lines) into LeipzigSentence[].
 */
export function parseGlossBlocksFromOutput(rawOutput: string): {
  sentences: LeipzigSentence[];
  syntaxNote?: string;
} {
  const sentences: LeipzigSentence[] = [];
  const blockRe = /```(?:gloss)?\s*([\s\S]*?)```/gi;
  const blocks: string[] = [];
  let lastEnd = 0;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(rawOutput)) !== null) {
    if (/\\gla\b/.test(m[1])) {
      blocks.push(m[1].trim());
      lastEnd = blockRe.lastIndex;
    }
  }
  let trailing = lastEnd > 0 ? rawOutput.slice(lastEnd).trim() : '';

  if (blocks.length === 0 && /\\gla\b/.test(rawOutput)) {
    // Model emitted bare \ex / \gla / \glb / \glc / \ft without fences
    blocks.push(rawOutput.trim());
    trailing = '';
  }

  for (const blk of blocks) {
    const lines = blk
      .replace(/\r\n/g, '\n')
      .replace(/\u00a0/g, ' ')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    let num = '';
    let ex = '';
    let gla = '';
    let glb = '';
    let glc = '';
    let ft = '';

    for (const line of lines) {
      if (line.startsWith('\\num')) num = line.replace(/^\\num\s*/, '').trim();
      else if (line.startsWith('\\ex')) ex = line.replace(/^\\ex\s*/, '').trim();
      else if (line.startsWith('\\gla')) gla = line.replace(/^\\gla\s*/, '').trim();
      else if (line.startsWith('\\glb')) glb = line.replace(/^\\glb\s*/, '').trim();
      else if (line.startsWith('\\glc')) glc = line.replace(/^\\glc\s*/, '').trim();
      else if (line.startsWith('\\ft')) ft = line.replace(/^\\ft\s*/, '').trim();
    }

    const glaTokens = gla ? gla.split(/\s+/).filter(Boolean) : [];
    const glbTokens = glb ? glb.split(/\s+/).filter(Boolean) : [];
    const glcTokens = glc ? parseGlcLineServer(glc) : [];
    const len = Math.max(glaTokens.length, glbTokens.length, glcTokens.length);
    if (len === 0) continue;

    const tokens = Array.from({ length: len }, (_, idx) => ({
      gla: glaTokens[idx] || '—',
      glb: glbTokens[idx] || '—',
      glc: glcTokens[idx] || '—',
    }));

    const cleanEx =
      ex ||
      (/[\u0F00-\u0FFF]/.test(gla)
        ? normalizeTibetanUnicodeSpacing(gla)
        : gla);

    sentences.push({
      num: num || undefined,
      ex: /[\u0F00-\u0FFF]/.test(cleanEx) ? normalizeTibetanUnicodeSpacing(cleanEx) : cleanEx,
      tokens,
      ft: ft.replace(/\*\*/g, '').trim(),
    });
  }

  return {
    sentences,
    syntaxNote: trailing && !trailing.startsWith('\\') ? trailing : undefined,
  };
}

function formatGlcTokenOut(raw: string): string {
  const clean = raw.replace(/[\[\]]/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '—';
  // Keep single-word tokens bare (clean LaTeX/Obsidian style), wrap multi-word tokens in [...]
  return /\s/.test(clean) ? `[${clean}]` : clean;
}

export function compileLeipzigSentencesToMarkdown(
  sentences: LeipzigSentence[],
  syntaxNote?: string,
): string {
  const blocks: string[] = [];

  for (const s of sentences) {
    if (!s.tokens || s.tokens.length === 0) continue;

    const hasTibetan = /[\u0F00-\u0FFF]/.test(s.ex);
    const cleanEx = (hasTibetan ? normalizeTibetanUnicodeSpacing(s.ex) : s.ex).trim();
    const glaLine = s.tokens.map((t) => cleanSingleToken(t.gla)).join(' ');
    const glbLine = s.tokens.map((t) => cleanSingleToken(t.glb)).join(' ');
    const glcLine = s.tokens.map((t) => formatGlcTokenOut(t.glc)).join(' ');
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

function buildFastGlossPrompts(params: {
  raw: string;
  pre: GlossPreprocessResult;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
}): { systemInstruction: string; userPrompt: string } {
  const systemInstruction = `你是專精古典藏語、梵語與西夏語的語文學家，嚴格遵循萊比錫語法標註規則（Leipzig Glossing Rules）直接輸出 Obsidian / LaTeX 行間對齊 \`\`\`gloss 區塊。

## 嚴格輸出規格（逐句拆分 · 藏文 Unicode 還原 · 1 對 1 詞數精確對齊）
1. **按分句拆分成獨立區塊**：
   - 若輸入包含多個分句（例如藏文以 \`།\` / \`།།\` 或 Wylie 以 \`/\` / \`//\` 斷句，或梵文以 \`।\` / \`॥\` 斷句），**請務必按分句逐一拆開**，分別輸出多個 \`\`\`gloss 區塊，編號依序寫作 \`\\num 第 1 句\`、\`\\num 第 2 句\`、\`\\num 第 3 句\`…（若僅 1 句亦標 \`\\num 第 1 句\`）。
   - 忽略開頭的頁碼標記（如 \`P. 151:\`、\`fol. 12a:\`），不要把頁碼當成待標註詞彙。
2. **藏文 Wylie 必須自動還原為藏文 Unicode**：
   - 即使輸入是威利轉寫（Wylie，例如 \`de nas lo tstsha ba rgya brtson 'grus seng ge...\`），\`\\ex\` 與 \`\\gla\` **一律必須輸出正確的藏文 Unicode**（且 \`\\ex\` 藏文字母之間絕不加 ASCII 空格，句末帶 \`།\`）；\`\\glb\` 輸出多音節以 \`-\` 連接的 EWTS Wylie（如 \`yang-thog-lha-khang\`、\`bzhugs\`、\`yod-pa'i\`、\`byas/\`）。
   - 梵語：\`\\ex\` 與 \`\\gla\` 用天城文（Devanagari）；\`\\glb\` 用 IAST（複合詞以 \`-\` 連接）。
   - 西夏語：\`\\ex\` 與 \`\\gla\` 用西夏文 Unicode；\`\\glb\` 用龔勳 GX2024.11（或 GHC）擬音。
3. **\`\\glc\` 風格（簡明繁體中文語義 ＋ 精準萊比錫語法縮寫）**：
   - 與 \`\\gla\`、\`\\glb\` **詞數 100% 嚴格一致**！
   - 實詞用精簡繁體中文（敬語可註 \`(敬)\`、謙詞 \`(謙)\`、古雅 \`(古雅)\`、過去式 \`(PST)\`），語法詞與格助詞用標準縮寫（如 \`-LOC\`、\`-NP-GEN\`、\`-PL\`、\`-ERG\`、\`-DAT\`、\`-ABL\`、\`-ALL/TERM\`、\`-TOP\`、\`-CONV(之後)\`、\`-CONV(因為/之後)\`、\`-CAUS\`、\`-AUX\`、\`-SFP\`、\`-NegP\`、\`-COORD\`）。
   - 單詞標註不加方括號（如 \`央托佛殿\`、\`-LOC\`、\`安住(敬)\`、\`存在-NP-GEN\`）；僅當某詞標註內含空格時才用方括號 \`[...]\` 包裹。
4. **\`\\ft\` 譯文**：提供流暢忠實的繁體中文翻譯，以雙引號 \`“……”\` 包裹，嚴禁出現 \`**\` 粗體符號。
5. ${
    params.includeSyntaxNote
      ? '在最後一個 ```gloss 區塊後方，用 2–3 句繁體中文簡明點出核心句法結構。'
      : '只輸出 ```gloss 區塊，不要加任何開場白或結尾說明。'
  }

範例格式：
\`\`\`gloss
\\num 第 1 句
\\ex ཡང་ཐོག་ལྷ་ཁང་ན་བཞུགས་ཡོད་པའི་དུས་སུ་མི་ཆོས་རྣམས་ཀྱིས་ལྷ་བླ་མ་ལ་ཡང་བྱོན་ནས་ཡོད་བྱས།
\\gla ཡང་ཐོག་ལྷ་ཁང་ ན་ བཞུགས་ ཡོད་པའི་ དུས་ སུ་ མི་ཆོས་ རྣམས་ ཀྱིས་ ལྷ་བླ་མ་ ལ་ ཡང་ བྱོན་ ནས་ ཡོད་ བྱས།
\\glb yang-thog-lha-khang na bzhugs yod-pa'i dus su mi-chos rnams kyis lha-bla-ma la yang byon nas yod byas/
\\glc 央托佛殿 -LOC 安住(敬) 存在-NP-GEN 時間 -LOC 俗人/世人 -PL -ERG 拉喇嘛 -DAT 也 來到(敬) -CONV(之後) 存在(完成體助動詞) 說/做(PST)
\\ft “在（他）安住於央托佛殿的時候，世人們向拉喇嘛也稟報說：「（他）已經來了。」”
\`\`\``;

  const hintLines: string[] = [];
  if (params.pre.normalized && params.pre.normalized !== params.raw) {
    hintLines.push(`【本機 VākBod 已預轉為標準藏／梵／西夏原文（請直接參考以確保拼寫零誤）】\n${params.pre.normalized}`);
  }
  if (params.pre.transliteration) {
    hintLines.push(`【原始轉寫／擬音對照】\n${params.pre.transliteration}`);
  }
  if (params.pre.tangutHints) {
    hintLines.push(`【本機西夏詞典與 GX 擬音參考】\n${params.pre.tangutHints}`);
  }

  const userPrompt = [
    `【待標註文本（偵測系統：${params.pre.script}）】\n${params.raw}`,
    ...hintLines,
    '請按分句拆分並直接輸出 1 對 1 精確對齊的 ```gloss 區塊（第 1 句、第 2 句…）：',
  ].join('\n\n');

  return { systemInstruction, userPrompt };
}

/**
 * Fast, streaming, low-token Leipzig Interlinear Gloss generator:
 * - Zero DharmaMitra dictionary/tagging queries!
 * - Zero nested JSON-schema compilation latency — streams direct ```gloss format immediately!
 * - Defaults to Gemini 4 Neon with minimal/low thinking for 2-5s response & minimal token spend.
 */
export async function streamGenerateLeipzigGloss(params: {
  text: string;
  lang?: GlossLang;
  model?: string;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
  label?: string;
  onTextDelta?: (delta: string) => void;
  onStatus?: (message: string) => void;
}): Promise<LeipzigGlossResult> {
  const raw = params.text.trim();
  if (!raw) {
    throw new Error('請提供需要進行萊比錫語法標註的梵語、藏語或西夏語文本。');
  }

  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error('尚未設定 Gemini API Key。請先點擊底部「設定」填入您的 Gemini API Key。');
  }

  // Shortcut: if user already pasted a valid ```gloss block, render instantly at 0 tokens!
  if (/\\gla\b/.test(raw) && /\\glc\b/.test(raw)) {
    const parsedDirect = parseGlossBlocksFromOutput(raw);
    if (parsedDirect.sentences.length > 0) {
      const md = compileLeipzigSentencesToMarkdown(parsedDirect.sentences, parsedDirect.syntaxNote);
      params.onTextDelta?.(md);
      return {
        markdown: md,
        sentences: parsedDirect.sentences,
        syntaxNote: parsedDirect.syntaxNote,
        detectedScript: detectScriptJs(raw),
        tokenUsage: { inputTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0 },
      };
    }
  }

  params.onStatus?.('本機零 Token 預處理（分詞／轉寫參考）…');
  const pre = await preprocessWithVakbod(raw, params.lang || 'auto');
  const model = params.model || 'gemini-4-neon';

  const { systemInstruction, userPrompt } = buildFastGlossPrompts({
    raw,
    pre,
    includeSyntaxNote: params.includeSyntaxNote,
    exampleStartNum: params.exampleStartNum,
  });

  params.onStatus?.(`連線 ${model} 串流生成萊比錫逐詞標註…`);
  const ai = new GoogleGenAI({ apiKey });

  const stream = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: userPrompt,
    generation_config: {
      thinking_level: 'low',
      temperature: 0.15,
      max_output_tokens: 4096,
    },
    stream: true,
  });

  let fullText = '';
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ev = event as any;
    if (ev.event_type === 'step.delta' && ev.delta?.type === 'text' && typeof ev.delta.text === 'string') {
      fullText += ev.delta.text;
      params.onTextDelta?.(ev.delta.text);
    } else if (ev.event_type === 'interaction.completed' && ev.interaction?.usage) {
      usage = ev.interaction.usage;
    }
  }

  recordUsage({
    feature: 'leipzig_gloss',
    model,
    usage,
    label: params.label || `萊比錫標註 (${pre.script})`,
  });

  const parsed = parseGlossBlocksFromOutput(fullText);
  if (parsed.sentences.length === 0) {
    throw new Error('模型未輸出有效的萊比錫 \\gla / \\glb / \\glc 結構，請重試。');
  }

  const syntaxNote = params.includeSyntaxNote && parsed.syntaxNote ? parsed.syntaxNote : undefined;
  const markdown = compileLeipzigSentencesToMarkdown(parsed.sentences, syntaxNote);

  return {
    markdown,
    sentences: parsed.sentences,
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

export async function generateLeipzigGloss(params: {
  text: string;
  lang?: GlossLang;
  model?: string;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
  label?: string;
}): Promise<LeipzigGlossResult> {
  return streamGenerateLeipzigGloss(params);
}
