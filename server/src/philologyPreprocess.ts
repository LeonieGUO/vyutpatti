import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPythonExecutable } from './platformUtils.js';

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

export function findPhilologyRoot(): string | null {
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

export function findPhilologyPython(philologyRoot: string): string {
  return findPythonExecutable([
    path.join(philologyRoot, '.venv'),
    path.resolve(PROJECT_ROOT, '.venv'),
    path.resolve(PROJECT_ROOT, '../sanskrit-tibetan-pipeline/.venv'),
  ]);
}

export function runPythonJson<T>(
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
  return text.replace(/([\u0F00-\u0F0C\u0F10-\u0FFF])[ \t]+([\u0F00-\u0FFF])/g, '$1$2');
}

function isLikelyTibetanWylie(text: string): boolean {
  if (/[\u0F00-\u0FFF\u0900-\u097F\u{17000}-\u{18AFF}]/u.test(text)) return false;
  const body = text.replace(/^(?:pp?\.|fols?\.?)\s*\d+[a-z\d–-]*\s*[:.]?\s*/i, '').trim();
  const hits = body.match(
    /\b(?:rgya|brtson|'grus|seng|tshur|gser|rgyal|gtad|spyan|'dren|gnyer|khums|rgyus|snyan|gsol|zhal|dka'|bsdos|srog|btang|byon|thugs|btags|'drongs|thabs|dgos|gsung|bzhugs|bshad|bsgom|rnam|sangs|rgyas|chos|bdud|'khor|dge|sdig|bsod|nams|kyi|gyi|gyis|kyis|nas|las|dang|pa'i|ba'i|po'i|bo'i|pas|bas|lo|tstsha|jo|bo|bla|ma|dgon|lha|btsun|zhus|bdog)\b/gi,
  );
  return (hits?.length || 0) >= 4;
}

export function detectScriptJs(text: string): string {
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
cleaned_text = re.sub(r"^(?:pp?\\.|fols?\\.?)\\s*\\d+[a-z\\d–-]*\\s*[:.]?\\s*", "", text.strip(), flags=re.I)
script = detect_script(cleaned_text)

wylie_markers = re.findall(
    r"\\b(?:rgya|brtson|'grus|seng|tshur|gser|rgyal|gtad|spyan|'dren|gnyer|khums|rgyus|snyan|gsol|zhal|dka'|bsdos|srog|btang|byon|thugs|btags|'drongs|thabs|dgos|gsung|bzhugs|bshad|bsgom|rnam|sangs|rgyas|chos|bdud|'khor|dge|sdig|bsod|nams|kyi|gyi|gyis|kyis|nas|las|dang|pa'i|ba'i|po'i|bo'i|pas|bas|lo|tstsha|jo|bo|bla|ma|dgon|lha|btsun|zhus|bdog)\\b",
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
