import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPythonExecutable } from './platformUtils.js';
import { GoogleGenAI } from '@google/genai';
import { runLocalFlagrainOcr, type FlagrainCursiveMode } from './flagrainOcrService.js';
import {
  getVyutpattiOcrStatus,
  runTangutDualCollateOcr,
  type TangutOcrEngineMode,
} from './vyutpattiOcrService.js';
import { getGeminiAccountStatus, runPromptWithGeminiAccount } from './geminiAccountService.js';
import {
  buildGlossCacheKey,
  extractPersonalGlossHints,
  getRelevantGrammarPromptBlock,
  getVerifiedTermOverridesForText,
  lookupGlossCache,
  storeGlossCache,
} from './grammarKbService.js';
import type { VerifiedTermOverride } from './corpusStore.js';
import {
  isOpenAiCompatActive,
  resolveOpenAiCompatConfig,
  streamOpenAiCompatChat,
} from './openaiCompatService.js';
import { getSettings, resolveApiKey } from './storage.js';
import {
  buildTangutRagCard,
  repairTangutGlbDeterministic,
} from './tangutRagGrounding.js';
import { sanitizeThinkingLevelForModel } from './thinkingRouter.js';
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
  engineUsed?: 'cache' | 'direct-paste' | 'local-tangut-glosser' | 'gemini-cli' | 'agy-cli' | 'gemini-api' | 'openai-compat';
  cacheStatus?: 'verified' | 'imported' | 'draft';
  tokenUsage: {
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
    totalTokens: number;
  };
}

function splitTokenEdges(raw: string): { lead: string; core: string; trail: string } {
  const leadMatch = raw.match(/^[「『《〈"“‘(\[]+/);
  const lead = leadMatch ? leadMatch[0] : '';
  const rest = raw.slice(lead.length);
  const trailMatch = rest.match(/[」』》〉"”’)\],.;:，。；：、！？!?།༎।॥]+$/);
  const trail = trailMatch ? trailMatch[0] : '';
  const core = trail ? rest.slice(0, rest.length - trail.length) : rest;
  return { lead, core, trail };
}

/**
 * Deterministically applies user-verified term overrides (`grammar_kb.json` user-term rules
 * & `status === 'verified'` corpus tokens) onto parsed Leipzig sentences — supporting both
 * single-token gloss replacement and greedy multi-token compound merging (1..4 tokens) while
 * guaranteeing strict 1-to-1 `\gla` / `\glb` / `\glc` alignment.
 */
function applyVerifiedTermOverridesToSentences(
  sentences: LeipzigSentence[],
  overrides: VerifiedTermOverride[],
): { sentences: LeipzigSentence[]; appliedCount: number } {
  if (!overrides.length || !sentences.length) {
    return { sentences, appliedCount: 0 };
  }
  const byForm = new Map<string, VerifiedTermOverride>();
  for (const ov of overrides) {
    if (ov.form && ov.glc && !byForm.has(ov.form)) {
      byForm.set(ov.form, ov);
    }
  }
  if (byForm.size === 0) {
    return { sentences, appliedCount: 0 };
  }

  let appliedCount = 0;
  const nextSentences = sentences.map((sent) => {
    const tokens = Array.isArray(sent.tokens) ? sent.tokens : [];
    const out: Array<{ gla: string; glb: string; glc: string }> = [];
    let i = 0;

    while (i < tokens.length) {
      let matchedSpan = 0;
      let matchedOverride: VerifiedTermOverride | null = null;
      let matchedLead = '';
      let matchedTrail = '';

      const maxSpan = Math.min(4, tokens.length - i);
      for (let span = maxSpan; span >= 1; span--) {
        let combinedCore = '';
        let valid = true;
        let spanLead = '';
        let spanTrail = '';

        for (let k = 0; k < span; k++) {
          const edges = splitTokenEdges(tokens[i + k].gla);
          if (!edges.core) {
            valid = false;
            break;
          }
          if (k === 0) spanLead = edges.lead;
          else if (edges.lead) {
            valid = false;
            break;
          }
          if (k === span - 1) spanTrail = edges.trail;
          else if (edges.trail) {
            valid = false;
            break;
          }
          combinedCore += edges.core;
        }

        if (!valid) continue;
        const ov = byForm.get(combinedCore);
        if (ov) {
          matchedSpan = span;
          matchedOverride = ov;
          matchedLead = spanLead;
          matchedTrail = spanTrail;
          break;
        }
      }

      if (matchedOverride && matchedSpan >= 1) {
        const mergedGlbs = tokens
          .slice(i, i + matchedSpan)
          .map((t) => String(t.glb || '').trim())
          .filter(Boolean)
          .join('-');
        const nextGlb =
          matchedSpan > 1
            ? matchedOverride.glb || mergedGlbs || '—'
            : tokens[i].glb && tokens[i].glb !== '—' && tokens[i].glb !== '?'
              ? tokens[i].glb
              : matchedOverride.glb || tokens[i].glb || '—';

        out.push({
          gla: `${matchedLead}${matchedOverride.form}${matchedTrail}`,
          glb: nextGlb,
          glc: matchedOverride.glc,
        });
        appliedCount += 1;
        i += matchedSpan;
      } else {
        out.push(tokens[i]);
        i += 1;
      }
    }

    return { ...sent, tokens: out };
  });

  return { sentences: nextSentences, appliedCount };
}

function findPhilologyRoot(): string | null {
  const candidates = [
    path.resolve(PROJECT_ROOT, 'server', 'philology'),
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

function findPhilologyPython(philologyRoot: string): string {
  return findPythonExecutable([
    path.join(philologyRoot, '.venv'),
    path.resolve(PROJECT_ROOT, '.venv'),
    path.resolve(PROJECT_ROOT, '../sanskrit-tibetan-pipeline/.venv'),
  ]);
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
          reject(new Error(stderr?.trim() || err.message || 'Vyutpatti 內建語文學引擎執行失敗。'));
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
            reject(new Error(`無法解析內建語文學引擎回傳資料：${trimmed.slice(0, 200)}`));
          }
        }
      },
    );
  });
}

export function getGlossCapabilities(): GlossCapabilities {
  const root = findPhilologyRoot();
  if (!root) {
    return {
      vakbodAvailable: false,
      hasDharmamitraOcr: false,
      hasTangutOcr: false,
      hasTangutLocalDb: false,
    };
  }
  const hasOcrDm = fs.existsSync(path.join(root, 'src', 'ocr_dharmamitra.py'));
  const hasOcrTgt = fs.existsSync(path.join(root, 'src', 'ocr_tangut.py'));
  const hasTangutDb =
    fs.existsSync(path.join(root, 'data', 'tangut', 'pronunciation_20250507.tsv')) &&
    fs.existsSync(path.join(root, 'data', 'tangut', 'tgt_data.db'));

  return {
    vakbodAvailable: true,
    hasDharmamitraOcr: hasOcrDm,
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

  const root = findPhilologyRoot();
  if (!root) {
    const script = lang === 'auto' ? detectScriptJs(trimmed) : lang;
    return {
      script,
      normalized: script.startsWith('tibetan') ? normalizeTibetanUnicodeSpacing(trimmed) : trimmed,
      transliteration: '',
      usedVakbod: false,
    };
  }

  const pythonBin = findPhilologyPython(root);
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
            form = t.get("token") or t.get("form") or ""
            pron = t.get("pron") or t.get("gx") or t.get("ghc") or ""
            zh = t.get("cn") or t.get("zh") or ""
            en = t.get("en") or ""
            meaning = zh or en
            if form and t.get("is_tangut", True):
                hint_parts.append(f"{form}={pron}({meaning[:28]})" if meaning else f"{form}={pron}")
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
  cursiveMode?: FlagrainCursiveMode;
  tangutEngine?: TangutOcrEngineMode;
}): Promise<{
  text: string;
  engine: string;
  lang: GlossLang;
  uncertainCount?: number;
}> {
  const root = findPhilologyRoot();
  if (!root) {
    throw new Error(
      '找不到 Vyutpatti 內建語文學模組（server/philology），請確認專案檔案完整。',
    );
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-ocr-'));
  const safeName = path.basename(params.filename).replace(/[^\w.\-\u4e00-\u9fff]/g, '_') || 'upload.png';
  const inputPath = path.join(tmpDir, safeName);
  const outDir = path.join(tmpDir, 'out');
  fs.writeFileSync(inputPath, params.buffer);

  const pythonBin = findPhilologyPython(root);

  try {
    if (params.lang === 'tangut') {
      const requestedEngine: TangutOcrEngineMode = params.tangutEngine || 'vyutpatti';

      // Prefer clean-room Vyutpatti-Tangut-OCR v4.0 unless user explicitly picked mixocr-only
      if (requestedEngine !== 'mixocr' && getVyutpattiOcrStatus().installed) {
        try {
          const v3Res = await runTangutDualCollateOcr({
            buffer: params.buffer,
            filename: params.filename,
            mode: requestedEngine === 'dual' ? 'dual' : 'vyutpatti',
            direction: 'auto',
            script: 'tangut',
            includeCrops: false,
            timeoutMs: 240_000,
          });
          if (v3Res.text.trim()) {
            return {
              text: v3Res.text.trim(),
              engine: v3Res.engine,
              lang: 'tangut',
              uncertainCount: v3Res.summary.diffChars,
            };
          }
        } catch {
          // Fall through to local mixocr / cloud fallback
        }
      }

      // Secondary local Tangut engine (tangut-mixocr) if explicitly requested or v3.0 unavailable
      try {
        const localRes = await runLocalFlagrainOcr({
          inputPath,
          direction: 'auto',
          cursiveMode: params.cursiveMode || 'auto',
          timeoutMs: 240_000,
        });
        if (localRes.text) {
          return {
            text: localRes.text.trim(),
            engine: localRes.engine,
            lang: 'tangut',
            uncertainCount: 0,
          };
        }
      } catch {
        // Gracefully fall back to hosted https://ocr.flagrain.cn/ (e.g. on Cloud Run)
      }

      const pyScript = `
import json, sys
from pathlib import Path
from src.ocr_tangut import run_flagrain_tangut_ocr

res = run_flagrain_tangut_ocr(Path(sys.argv[1]), Path(sys.argv[2]))
print(json.dumps({
    "text": res.get("text", ""),
    "engine": "FlagRain 西夏文 OCR (ocr.flagrain.cn 雲端介面)",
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
 * Supports BOTH separate ```gloss blocks per sentence AND multiple sentences stacked inside a single
 * ```gloss block (or unfenced output), flushing whenever a new \num / \ex / \gla starts after prior tokens.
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

    const flushSentence = () => {
      const glaTokens = gla ? gla.split(/\s+/).filter(Boolean) : [];
      const glbTokens = glb ? glb.split(/\s+/).filter(Boolean) : [];
      const glcTokens = glc ? parseGlcLineServer(glc) : [];
      const len = Math.max(glaTokens.length, glbTokens.length, glcTokens.length);
      if (len > 0) {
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
      num = '';
      ex = '';
      gla = '';
      glb = '';
      glc = '';
      ft = '';
    };

    for (const line of lines) {
      if (/^\\num(?:\s|$)/.test(line)) {
        if (gla || glb || glc || ex || num) flushSentence();
        num = line.replace(/^\\num\s*/, '').trim();
      } else if (/^\\ex(?:\s|$)/.test(line)) {
        if (ex || gla || glb || glc) flushSentence();
        ex = line.replace(/^\\ex\s*/, '').trim();
      } else if (/^\\gla(?:\s|$)/.test(line)) {
        if (gla) flushSentence();
        gla = line.replace(/^\\gla\s*/, '').trim();
      } else if (/^\\glb(?:\s|$)/.test(line)) {
        glb = line.replace(/^\\glb\s*/, '').trim();
      } else if (/^\\glc(?:\s|$)/.test(line)) {
        glc = line.replace(/^\\glc\s*/, '').trim();
      } else if (/^\\ft(?:\s|$)/.test(line)) {
        ft = line.replace(/^\\ft\s*/, '').trim();
      } else if (ex && !gla && !glb && !glc && !ft && !line.startsWith('\\')) {
        // Preserve multi-line \ex continuations instead of silently dropping lines 2..N
        ex = `${ex} ${line}`.trim();
      }
    }
    flushSentence();
  }

  return {
    sentences,
    syntaxNote: trailing && !trailing.startsWith('\\') ? trailing : undefined,
  };
}

/**
 * Verifies that parsed Leipzig sentences reasonably cover the input script characters
 * so severely truncated/corrupted drafts are never served from or saved into runtime cache.
 */
export function hasSufficientScriptCoverage(
  sourceText: string,
  sentences: LeipzigSentence[],
  script: string,
): boolean {
  if (!sentences || sentences.length === 0) return false;
  const outputCombined = sentences
    .map((s) => `${s.ex || ''} ${(s.tokens || []).map((t) => t.gla || '').join('')}`)
    .join(' ');

  if (script === 'tangut') {
    const srcChars = sourceText.match(/[\u{17000}-\u{187FF}\u{18800}-\u{18AFF}\u{18D00}-\u{18D7F}]/gu) || [];
    if (srcChars.length < 4) return true;
    const outGlaChars = sentences
      .flatMap((s) => (s.tokens || []).map((t) => t.gla || ''))
      .join('')
      .match(/[\u{17000}-\u{187FF}\u{18800}-\u{18AFF}\u{18D00}-\u{18D7F}]/gu) || [];
    return outGlaChars.length / srcChars.length >= 0.6;
  }
  if (script.startsWith('tibetan')) {
    const srcChars = sourceText.match(/[\u0F40-\u0FBC]/g) || [];
    if (srcChars.length < 8) return true;
    const outChars = outputCombined.match(/[\u0F40-\u0FBC]/g) || [];
    return outChars.length / srcChars.length >= 0.55;
  }
  if (script.startsWith('sanskrit')) {
    const srcChars = sourceText.match(/[\u0900-\u097F]/g) || [];
    if (srcChars.length < 8) return true;
    const outChars = outputCombined.match(/[\u0900-\u097F]/g) || [];
    return outChars.length / srcChars.length >= 0.55;
  }
  return true;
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

function buildCompactGlossPrompts(params: {
  raw: string;
  pre: GlossPreprocessResult;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
}): { systemInstruction: string; userPrompt: string } {
  const script = params.pre.script || 'mixed';
  const startNum = params.exampleStartNum || 1;
  const isEn = (getSettings().appLanguage || 'zh') === 'en';

  // Emit ONLY the 1-line rule for the detected script (saves ~450 input tokens per call!)
  let scriptRule = isEn
    ? 'Tibetan \\ex/\\gla in space-free Unicode, \\glb in hyphenated EWTS Wylie; Sanskrit \\ex/\\gla in Devanagari, \\glb in IAST; Tangut \\ex/\\gla in Tangut Unicode, \\glb in GX2024.11.'
    : '藏文 \\ex/\\gla 用無空格藏文 Unicode、\\glb 用 EWTS Wylie（多音節以 - 連）；梵文 \\ex/\\gla 用天城文、\\glb 用 IAST；西夏文 \\ex/\\gla 用西夏文 Unicode、\\glb 用 GX2024.11。';
  if (script.startsWith('tibetan')) {
    scriptRule = isEn
      ? 'Classical Tibetan: \\ex and \\gla in Tibetan Unicode (no ASCII spaces inside \\ex, ending with །); \\glb in hyphenated EWTS Wylie; split clauses at ། / །།.'
      : '古典藏語：\\ex 與 \\gla 輸出藏文 Unicode（\\ex 字母間絕不加空格，句末帶 །）；\\glb 輸出多音節以 - 連接之 EWTS Wylie；按 ། / །། 分句拆塊。';
  } else if (script.startsWith('sanskrit')) {
    scriptRule = isEn
      ? 'Sanskrit: \\ex and \\gla in Devanagari (undo sandhi in \\gla); \\glb in IAST (hyphenate compounds); split sentences at । / ॥.'
      : '梵語：\\ex 與 \\gla 用天城文 Devanagari（\\gla 按連聲切分）；\\glb 用 IAST（複合詞以 - 連接）；按 । / ॥ 分句拆塊。';
  } else if (script === 'tangut') {
    scriptRule = isEn
      ? 'Tangut (V4 Rgyalrongic-Adapted Standard): \\ex and \\gla in pure Tangut Unicode (no boundary symbols in \\gla); \\glb in Gong Xun GX2024.11 (`.` inside compounds); use `-` for word-level verbal affixes (DIR1-, DIR2-, NEG-, PROH-, POT-, -1SG/-2SG/-1PL, -CAUS, -APPL, -PRF, -PROG, -FUT), `=` for non-independent phrase/clause-edge morphemes (=GEN, =OBJ, =ERG, =LOC, =INE, =SUPE, =SUBE, =INS, =COM, =TOP, =FOC, =COND, =CONC, =CVB, =SFP, =NMLZ, =PL, =INDF), and `~` for full/partial stem reduplication (`~RED`), attaching affixes/enclitics directly to their host (e.g. `𗱥𗫂` | `lhi²=ta¹` | `wet=TOP`, `𘖑𘜕` | `mə¹-rkir²` | `NEG-dare`). Keep QUOT (𘘣/𘘥; gloss as verb when verbal, otherwise bare QUOT) and COP (𘟂/𗨻) free without `=`.'
      : '西夏語（V4 向門微調標準）：\\ex 與 \\gla 保持純淨西夏文 Unicode（不插邊界符）；\\glb 用龔勳 GX2024.11 擬音（複合詞以 . 分隔）；嚴格區分三類邊界並與宿主詞拼連：(1) `-` 標詞級動詞詞綴（DIR1-/DIR2-/NEG-/PROH-/POT-，人稱一致 -1SG/-2SG/-1PL，體貌配價 -CAUS/-APPL/-PRF/-PROG/-FUT）；(2) `=` 標短語／小句右緣非獨立性語素（格助詞 =GEN/=OBJ/=ERG/=LOC/=INE/=SUPE/=SUBE/=INS/=COM、話題焦點 =TOP/=FOC、子句末連詞 =COND/=CONC/=CVB、句末語氣 =SFP、短語名化與量化 =NMLZ/=PL/=INDF，如 `𗱥𗫂` | `lhi²=ta¹` | `濕=TOP`）；(3) `~` 標完全及部分詞幹重疊（如 `lla̱h²~lla̱h²` | `多~RED`）。`QUOT`（𘘣/𘘥，動詞性語境直譯動詞，餘標獨立 QUOT）與 `COP`（𘟂/𗨻）一律不標 `=`。';
  }

  const systemInstruction = isEn
    ? `You are a Sanskrit, Classical Tibetan, and Tangut philologist. Strictly output Leipzig-compliant \`\`\`gloss blocks (numbered from \\num Sentence ${startNum}; wrap EACH input line or clause in its OWN separate \`\`\`gloss ... \`\`\` block and cover 100% of the input text without omitting any line or character; ignore leading page prefixes such as P.151:).
Spec:
1. ${scriptRule}
2. \\gla / \\glb / \\glc MUST have 100% identical token counts; write \\glc in concise English lexical glosses + pure standard Leipzig abbreviations (e.g., -ERG/-GEN/-DAT/-LOC/-ABL/-ALL/-TOP/-NP/-CONV/-PFV/-CAUS/-AUX/-SFP/-NEG, honorific .HON). NEVER attach redundant lexical words to pure functional tags (write GEN / -GEN, LOC / -LOC, INS / -INS, 1SG — NEVER hybrid forms like of.GEN or at.LOC).
3. Verbal semantics: explicitly attend to verbal volitionality/control (autonomous/volitional vs. heteronomous/non-volitional, e.g., Tangut 𗔘 mo¹ = heteronomous/non-volitional 'hear', matching Classical Tibetan ཐོས་ thos rather than volitional ཉན་ nyan 'listen') and transitivity/valency (TR vs. INTR, causatives, stem alternations).
4. \\ft: natural, lucid, idiomatic academic English translation strictly respecting the original Tangut/Tibetan/Sanskrit syntactic structure (in double quotes, no ** bold).
5. ${
        params.includeSyntaxNote
          ? 'Append a concise 2-sentence English syntactic note after the final block.'
          : 'Output ONLY ```gloss blocks with zero extra commentary.'
      }`
    : `你是梵藏西夏語文學家，嚴格依萊比錫規則輸出 \`\`\`gloss 區塊（從 \\num 第 ${startNum} 句 起按原句／分行拆成多個獨立的 \`\`\`gloss ... \`\`\` 區塊，每句獨立成塊，完整覆蓋全部原文不可遺漏任何一行或任一字；忽略開頭頁碼如 P.151:）。
規格：
1. ${scriptRule}
2. \\gla / \\glb / \\glc 詞數須 100% 一一對應；\\glc 用簡明現代繁體中文語義＋純粹標準萊比錫縮寫（如 -ERG/-GEN/-DAT/-LOC/-ABL/-ALL/-TOP/-NP/-CONV/-PFV/-CAUS/-AUX/-SFP/-NEG，敬語註 .HON）。嚴禁「偽古文混合標籤」（禁止「之.GEN」「於.LOC」「以.INS」「者.NMLZ」「我.1SG」等，虛詞一律直接標純標籤 GEN / LOC / INS / NMLZ / 1SG）。
3. 動詞語義須嚴格區分意願性（控制／自主 autonomous vs. 非意願／他主 heteronomous，如西夏文 𗔘 mo¹ 為非意願之「聽、聽到」，對應藏語 ཐོས་ thos 而非意願性的 ཉན་ nyan「傾聽」，必要時標註 .NVOL）及及物性／配價（及物、不及物、使動與詞幹交替）。
4. \\ft 譯文規範：在不含佛教專有名詞時，必須使用流暢明白的現代漢語翻譯，同時嚴格忠實於西夏語（或藏梵原典）本身的句法結構；嚴禁刻意造作偽古文（禁「是以」「夫」「哉」「歟」等刻意仿古虛詞；僅保留確實存在的佛學專名或固定經題）。雙引號包裹，禁 ** 粗體。
5. ${
        params.includeSyntaxNote
          ? '末塊後附 2 句繁體中文核心句法說明。'
          : '僅輸出 ```gloss 區塊，零廢話。'
      }`;

  // Avoid sending duplicate copies of the same text!
  const canonicalText = (params.pre.normalized || params.raw).trim();
  const blocks: string[] = [`【原文 (${script})】\n${canonicalText}`];

  // Only include transliteration if it adds distinct information (not identical to canonicalText)
  if (
    params.pre.transliteration &&
    params.pre.transliteration.trim() !== canonicalText &&
    !params.pre.tangutHints
  ) {
    blocks.push(`【轉寫參考】\n${params.pre.transliteration.trim()}`);
  }
  if (script === 'tangut') {
    const ragCard = buildTangutRagCard(canonicalText);
    if (ragCard) {
      blocks.push(
        isEn
          ? `${ragCard}\n(Strict Anti-Hallucination Rule: Ground all Tangut GX2024.11 phonology, Buddhist terms, and verb stems strictly in this reference card; never fabricate unprovided Tibetan/Sanskrit parallels or catalog IDs; mark uncertain readings [存疑].)`
          : `${ragCard}\n（嚴格反幻覺紀律：所有擬音、佛學專名與動詞詞幹請優先忠實依據上述卡片進行語境消歧；嚴禁憑空捏造未提供的藏文／梵文平行本或 Unicode／李範文編號；不確定處請標記 [存疑]。）`,
      );
    }
  }
  if (params.pre.tangutHints) {
    blocks.push(
      isEn
        ? `【Tangut GX2024.11 Lexicon (Authoritative; ground lexical glosses here and do NOT fabricate unrelated meanings)】\n${params.pre.tangutHints}`
        : `【西夏 GX2024.11 詞典（權威參考：實詞與專名請嚴格依據詞典釋義，切勿脫離字義臆測）】\n${params.pre.tangutHints}`,
    );
  }

  const grammarBlock = getRelevantGrammarPromptBlock(script, canonicalText, 12);
  if (grammarBlock) {
    blocks.push(grammarBlock);
  }
  const personalHints = extractPersonalGlossHints(canonicalText, 10);
  if (personalHints) {
    blocks.push(personalHints);
  }

  return {
    systemInstruction,
    userPrompt: blocks.join('\n\n'),
  };
}

/**
 * Ultra-low-token / Zero-token Leipzig Interlinear Gloss generator:
 * 1. Direct ```gloss paste -> 0 tokens
 * 2. Local Gloss Cache hit (gloss_cache.json) -> 0 tokens
 * 3. Logged-in Google/Gemini Account OAuth CLI (`gemini-cli` / `agy-cli`) -> $0 API tokens!
 * 4. Compact language-targeted Gemini API fallback (no duplicate inputs, adaptive minimal/low thinking, ~60% fewer tokens)
 */
export async function streamGenerateLeipzigGloss(params: {
  text: string;
  lang?: GlossLang;
  model?: string;
  includeSyntaxNote?: boolean;
  exampleStartNum?: number;
  label?: string;
  forceRefresh?: boolean;
  preferAccountOAuth?: boolean;
  onTextDelta?: (delta: string) => void;
  onStatus?: (message: string) => void;
}): Promise<LeipzigGlossResult> {
  const raw = params.text.trim();
  if (!raw) {
    throw new Error('請提供需要進行萊比錫語法標註的梵語、藏語或西夏語文本。');
  }

  // 1. Shortcut: if user already pasted a valid ```gloss block, render instantly at 0 tokens!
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
        engineUsed: 'direct-paste',
        tokenUsage: { inputTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0 },
      };
    }
  }

  params.onStatus?.('本機零 Token 預處理（分詞／轉寫／語法庫比對）…');
  const pre = await preprocessWithVakbod(raw, params.lang || 'auto');

  // 2. Local Gloss Cache hit -> instant 0-token response!
  const cacheKey = buildGlossCacheKey({
    text: pre.normalized || raw,
    lang: pre.script,
    includeSyntaxNote: params.includeSyntaxNote,
  });
  if (!params.forceRefresh) {
    const cached = lookupGlossCache(cacheKey);
    const cacheValid =
      cached &&
      cached.sentences.length > 0 &&
      (cached.status !== 'draft' ||
        hasSufficientScriptCoverage(pre.normalized || raw, cached.sentences, pre.script));
    if (cacheValid && cached) {
      const hitLabel =
        cached.status === 'verified'
          ? '已審定個人語料庫'
          : cached.status === 'imported'
            ? '學界文獻語料庫'
            : '本機 AI 暫存快取（未校對）';
      params.onStatus?.(`✓ 命中${hitLabel}（0 Token）`);
      params.onTextDelta?.(cached.markdown);
      return {
        markdown: cached.markdown,
        sentences: cached.sentences,
        syntaxNote: cached.syntaxNote,
        detectedScript: cached.detectedScript || pre.script,
        engineUsed: 'cache',
        cacheStatus: cached.status || 'draft',
        tokenUsage: { inputTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0 },
      };
    }
  }

  const settings = getSettings();

  // 2.5 Optional Local Fine-Tuned Tangut NLP Engine (tangut-glosser MLX QLoRA · 0 Token!)
  // Honor explicit cloud/Antigravity model choices; only route to local MLX when explicitly chosen
  // (`local:tangut-mlx`) or when no explicit model was specified while localTangutGlosserEnabled is on.
  const requestedModel = (params.model || '').trim();
  const shouldUseLocalTangutMlx =
    pre.script === 'tangut' &&
    (requestedModel === 'local:tangut-mlx' || (!requestedModel && settings.localTangutGlosserEnabled));

  if (shouldUseLocalTangutMlx) {
    const baseUrl = (settings.localTangutGlosserUrl || 'http://127.0.0.1:8765').replace(/\/+$/, '');
    const targetText = pre.normalized || raw;
    const targetLines = targetText
      .split(/\r?\n/)
      .map((ln) => ln.trim())
      .filter(Boolean);
    const verifiedOverrides = getVerifiedTermOverridesForText('tangut', targetText, 24);
    params.onStatus?.(
      verifiedOverrides.length > 0
        ? `正在呼叫本地微調西夏語 NLP 模型（${baseUrl} · 共 ${targetLines.length} 句 · 帶入 ${verifiedOverrides.length} 條個人審定詞彙 · 0 Token）…`
        : `正在呼叫本地微調西夏語 NLP 模型（${baseUrl} · 共 ${targetLines.length} 句 · 0 Token）…`,
    );
    try {
      const allSentences: LeipzigSentence[] = [];
      let detectedEngine = 'local-tangut-glosser';
      const startNum = params.exampleStartNum || 1;
      for (let lineIdx = 0; lineIdx < targetLines.length; lineIdx += 1) {
        const lineText = targetLines[lineIdx];
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 45000);
        const resp = await fetch(`${baseUrl}/gloss`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: lineText,
            startNum: targetLines.length > 1 ? startNum + lineIdx : undefined,
            verifiedTerms: verifiedOverrides.map((v) => ({
              form: v.form,
              glb: v.glb,
              glc: v.glc,
            })),
          }),
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const data = (await resp.json()) as { markdown?: string; engine?: string };
        if (data.engine) detectedEngine = data.engine;
        const parsedLine = parseGlossBlocksFromOutput(data.markdown || '');
        for (const s of parsedLine.sentences) {
          allSentences.push({
            ...s,
            num: s.num || (targetLines.length > 1 ? String(startNum + lineIdx) : undefined),
          });
        }
      }

      if (allSentences.length > 0) {
        const applied = applyVerifiedTermOverridesToSentences(allSentences, verifiedOverrides);
        const repaired = repairTangutGlbDeterministic(applied.sentences);
        const md = compileLeipzigSentencesToMarkdown(repaired.sentences);
        if (hasSufficientScriptCoverage(targetText, repaired.sentences, 'tangut')) {
          storeGlossCache({
            key: cacheKey,
            lang: 'tangut',
            status: 'draft',
            engine: detectedEngine,
            textSnippet: targetText.slice(0, 120),
            markdown: md,
            sentences: repaired.sentences,
            detectedScript: 'tangut',
            updatedAt: new Date().toISOString(),
          });
        }
        const overrideSuffix =
          applied.appliedCount > 0 ? ` · 已套用 ${applied.appliedCount} 處個人審定詞彙` : '';
        const repairSuffix =
          repaired.repairedTokens > 0 ? ` · 已校核修復 ${repaired.repairedTokens} 處 GX2024 擬音` : '';
        params.onStatus?.(
          `✓ 本地西夏語 NLP 模型完成（${detectedEngine}${overrideSuffix}${repairSuffix} · 0 Token）`,
        );
        params.onTextDelta?.(md);
        return {
          markdown: md,
          sentences: repaired.sentences,
          detectedScript: 'tangut',
          engineUsed: 'local-tangut-glosser',
          tokenUsage: { inputTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0 },
        };
      }
    } catch {
      params.onStatus?.('本地西夏語模型未回應，自動切換至 Gemini 通道…');
    }
  }

  const { systemInstruction, userPrompt } = buildCompactGlossPrompts({
    raw,
    pre,
    includeSyntaxNote: params.includeSyntaxNote,
    exampleStartNum: params.exampleStartNum,
  });

  // 3. Mainland China / OpenAI-compatible API Provider (DeepSeek / Qwen / GLM / Kimi / Doubao / Custom)
  // Always honor the user's selected OpenAI-compatible provider before falling into Gemini / Antigravity CLI paths.
  if (isOpenAiCompatActive()) {
    const compatCfg = resolveOpenAiCompatConfig(params.model);
    params.onStatus?.(`透過 ${compatCfg.preset.label}（${compatCfg.model}）串流生成萊比錫標註…`);
    const res = await streamOpenAiCompatChat({
      systemInstruction,
      userPrompt,
      model: compatCfg.model,
      temperature: 0.1,
      maxTokens: 3072,
      onTextDelta: params.onTextDelta,
    });
    recordUsage({
      feature: 'leipzig_gloss',
      provider: res.provider,
      model: res.modelUsed,
      usage: res.usage,
      label: params.label || `萊比錫標註 (${pre.script} · ${res.provider})`,
    });
    const parsed = parseGlossBlocksFromOutput(res.fullText);
    if (parsed.sentences.length === 0) {
      throw new Error('模型未輸出有效的萊比錫 \\gla / \\glb / \\glc 結構，請重試。');
    }
    const finalSentences =
      pre.script === 'tangut'
        ? repairTangutGlbDeterministic(parsed.sentences).sentences
        : parsed.sentences;
    const syntaxNote = params.includeSyntaxNote && parsed.syntaxNote ? parsed.syntaxNote : undefined;
    const markdown = compileLeipzigSentencesToMarkdown(finalSentences, syntaxNote);
    if (hasSufficientScriptCoverage(pre.normalized || raw, finalSentences, pre.script)) {
      storeGlossCache({
        key: cacheKey,
        lang: pre.script,
        status: 'draft',
        engine: `${res.provider}:${res.modelUsed}`,
        textSnippet: (pre.normalized || raw).slice(0, 120),
        markdown,
        sentences: finalSentences,
        syntaxNote,
        detectedScript: pre.script,
        updatedAt: new Date().toISOString(),
      });
    }
    return {
      markdown,
      sentences: finalSentences,
      syntaxNote,
      detectedScript: pre.script,
      engineUsed: 'openai-compat',
      tokenUsage: {
        inputTokens: res.usage.total_input_tokens,
        outputTokens: res.usage.total_output_tokens,
        thoughtTokens: res.usage.total_thought_tokens,
        totalTokens: res.usage.total_tokens,
      },
    };
  }

  // 3.5 Optional Zero-API-Token Antigravity CLI mode ONLY when explicitly requested (or when no API key exists)
  const account = getGeminiAccountStatus();
  const accountCliEngine =
    account.activeEngine === 'gemini-cli' || account.activeEngine === 'agy-cli'
      ? account.activeEngine
      : null;
  const hasApiKey = Boolean(resolveApiKey());
  const shouldUseAccountCli =
    accountCliEngine !== null &&
    (params.preferAccountOAuth === true ||
      params.model === 'agy:gemini-4-neon-low' ||
      params.model === 'agy:gemini-4-neon-medium' ||
      !hasApiKey);

  if (shouldUseAccountCli && accountCliEngine) {
    try {
      const requestedAgyModel = params.model?.startsWith('agy:')
        ? params.model.slice(4)
        : 'gemini-4-neon-low';
      params.onStatus?.(`透過 Antigravity（${requestedAgyModel} · $0 API 費）生成萊比錫標註…`);
      const combinedPrompt = `${systemInstruction}\n\n${userPrompt}`;
      const cliRes = await runPromptWithGeminiAccount({
        prompt: combinedPrompt,
        preferredEngine: accountCliEngine,
        geminiCliModel: requestedAgyModel,
        allowApiFallback: false,
        onDelta: params.onTextDelta,
        onStatus: params.onStatus,
      });

      const parsed = parseGlossBlocksFromOutput(cliRes.text);
      if (parsed.sentences.length > 0) {
        const finalSentences =
          pre.script === 'tangut'
            ? repairTangutGlbDeterministic(parsed.sentences).sentences
            : parsed.sentences;
        const syntaxNote = params.includeSyntaxNote && parsed.syntaxNote ? parsed.syntaxNote : undefined;
        const markdown = compileLeipzigSentencesToMarkdown(finalSentences, syntaxNote);
        if (hasSufficientScriptCoverage(pre.normalized || raw, finalSentences, pre.script)) {
          storeGlossCache({
            key: cacheKey,
            lang: pre.script,
            status: 'draft',
            engine: `${cliRes.engine}:${requestedAgyModel}`,
            textSnippet: (pre.normalized || raw).slice(0, 120),
            markdown,
            sentences: finalSentences,
            syntaxNote,
            detectedScript: pre.script,
            updatedAt: new Date().toISOString(),
          });
        }
        return {
          markdown,
          sentences: finalSentences,
          syntaxNote,
          detectedScript: pre.script,
          engineUsed: cliRes.engine,
          tokenUsage: { inputTokens: 0, outputTokens: 0, thoughtTokens: 0, totalTokens: 0 },
        };
      }
    } catch {
      // Seamlessly fall back to Gemini API if API key is configured
      if (!resolveApiKey()) {
        throw new Error(
          '本機 @Gemini 帳號執行失敗，且尚未設定備援 Gemini API Key。請先點底部「@Gemini」檢查登入狀態。',
        );
      }
      params.onStatus?.('@Gemini 帳號暫時無回應，改用精簡省 Token Gemini API…');
    }
  }

  // 4. Compact Low-Token Gemini API Fallback
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error(
      '尚未登入 @Gemini 帳號，也未設定 Gemini API Key。建議點擊底部「@Gemini」登入您的 Google 帳號（$0 計費）。',
    );
  }

  const ecoPreferred = settings.ecoTokenMode !== false;
  const requestedApiModel =
    params.model && !params.model.startsWith('agy:') && /^gemini-/i.test(params.model)
      ? params.model
      : '';
  const model =
    requestedApiModel ||
    (ecoPreferred ? 'gemini-3.5-flash-lite' : settings.translationModel || 'gemini-4-neon');
  const thinkingLevel = sanitizeThinkingLevelForModel(model, ecoPreferred ? 'minimal' : 'low');

  params.onStatus?.(`連線 ${model}（精簡省 Token · thinking=${thinkingLevel}）串流生成…`);
  const ai = new GoogleGenAI({ apiKey });

  const stream = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: userPrompt,
    generation_config: {
      thinking_level: thinkingLevel,
      temperature: 0.1,
      max_output_tokens: 3072,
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

  const finalSentences =
    pre.script === 'tangut'
      ? repairTangutGlbDeterministic(parsed.sentences).sentences
      : parsed.sentences;
  const syntaxNote = params.includeSyntaxNote && parsed.syntaxNote ? parsed.syntaxNote : undefined;
  const markdown = compileLeipzigSentencesToMarkdown(finalSentences, syntaxNote);

  if (hasSufficientScriptCoverage(pre.normalized || raw, finalSentences, pre.script)) {
    storeGlossCache({
      key: cacheKey,
      lang: pre.script,
      status: 'draft',
      engine: `gemini-api:${model}`,
      textSnippet: (pre.normalized || raw).slice(0, 120),
      markdown,
      sentences: finalSentences,
      syntaxNote,
      detectedScript: pre.script,
      updatedAt: new Date().toISOString(),
    });
  }

  return {
    markdown,
    sentences: finalSentences,
    syntaxNote,
    detectedScript: pre.script,
    engineUsed: 'gemini-api',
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
