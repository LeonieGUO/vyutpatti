import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { getFlagrainPythonBin, getFlagrainRepoDir } from './flagrainOcrService.js';
import { getVenvPythonCandidates } from './platformUtils.js';

const execFileAsync = promisify(execFile);

export type TangutOcrEngineMode = 'dual' | 'vyutpatti' | 'mixocr';

export interface DualCollateBilmCandidate {
  char: string;
  prob: number;
}

export interface DualCollateToken {
  index: number;
  charA: string;
  charB: string;
  status: 'agree' | 'diff' | 'only_a' | 'only_b';
  selected: string;
  bilmCandidates: DualCollateBilmCandidate[];
}

export interface DualCollateLine {
  page: number;
  lineIndex: number;
  vertical: boolean;
  bbox: [number, number, number, number];
  textA: string;
  textB: string;
  cropDataUrl: string;
  tokens: DualCollateToken[];
}

export interface DualCollateSummary {
  lineCount: number;
  totalChars: number;
  agreeChars: number;
  diffChars: number;
  agreementRate: number;
  seconds: number;
}

export interface DualCollateResult {
  mode: TangutOcrEngineMode;
  dualActive: boolean;
  engine: string;
  engineAName: string;
  engineBName: string;
  mixocrAvailable: boolean;
  text: string;
  textA: string;
  textB: string;
  summary: DualCollateSummary;
  lines: DualCollateLine[];
}

export interface VyutpattiOcrStatus {
  installed: boolean;
  ocrHome: string;
  hasGlyphV3: boolean;
  hasLineV3: boolean;
  hasBilmV3: boolean;
  hasTableV3: boolean;
  mixocrAvailable: boolean;
  dualCollationReady: boolean;
  version: string;
}

export function getVyutpattiOcrHome(): string {
  return process.env.VYUTPATTI_OCR_HOME || path.join(os.homedir(), '.vyutpatti-ocr');
}

function findDualCollateScript(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'server', 'philology', 'src', 'dual_tangut_collate.py'),
    path.resolve(process.cwd(), 'philology', 'src', 'dual_tangut_collate.py'),
    path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', 'philology', 'src', 'dual_tangut_collate.py'),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function findVyutpattiPythonBin(): string {
  const v3Venv = path.join(getVyutpattiOcrHome(), '.venv');
  for (const c of getVenvPythonCandidates(v3Venv)) {
    if (fs.existsSync(c)) return c;
  }
  const fgPy = getFlagrainPythonBin();
  if (fs.existsSync(fgPy)) return fgPy;
  return 'python3';
}

export function getVyutpattiOcrStatus(): VyutpattiOcrStatus {
  const home = getVyutpattiOcrHome();
  const hasGlyphV3 = fs.existsSync(path.join(home, 'glyph_v3', 'vyutpatti_glyph_v3.json'));
  const hasLineV3 = fs.existsSync(path.join(home, 'line_v3', 'vyutpatti_line_v3.json'));
  const hasBilmV3 = fs.existsSync(path.join(home, 'bilm_v3', 'vyutpatti_bilm_v3.json'));
  const hasTableV3 = fs.existsSync(path.join(home, 'table_v3', 'tangut_phonology.json'));
  const installed = hasLineV3 && hasGlyphV3;
  const mixocrAvailable = fs.existsSync(path.join(getFlagrainRepoDir(), 'web', 'app', 'engine.py'));
  return {
    installed,
    ocrHome: home,
    hasGlyphV3,
    hasLineV3,
    hasBilmV3,
    hasTableV3,
    mixocrAvailable,
    dualCollationReady: installed && mixocrAvailable,
    version: installed ? '3.0.0' : '',
  };
}

export async function runTangutDualCollateOcr(params: {
  buffer: Buffer;
  filename: string;
  mode?: TangutOcrEngineMode;
  direction?: 'auto' | 'h' | 'v';
  script?: 'tangut' | 'auto';
  includeCrops?: boolean;
  timeoutMs?: number;
}): Promise<DualCollateResult> {
  const scriptPath = findDualCollateScript();
  if (!scriptPath) {
    throw new Error('找不到雙引擎西夏文機器校勘模組（dual_tangut_collate.py）。');
  }
  const pyBin = findVyutpattiPythonBin();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-dual-ocr-'));
  const safeName = path.basename(params.filename).replace(/[^\w.\-\u4e00-\u9fff]/g, '_') || 'upload.png';
  const inputPath = path.join(tmpDir, safeName);
  const outJson = path.join(tmpDir, 'collation.json');
  fs.writeFileSync(inputPath, params.buffer);

  const mode: TangutOcrEngineMode = params.mode || 'dual';
  const args = [
    scriptPath,
    inputPath,
    '--mode',
    mode,
    '--direction',
    params.direction || 'auto',
    '--script',
    params.script || 'tangut',
    '--out',
    outJson,
  ];
  if (params.includeCrops === false) {
    args.push('--no-crops');
  }

  try {
    await execFileAsync(pyBin, args, {
      timeout: params.timeoutMs || 240_000,
      maxBuffer: 40 * 1024 * 1024,
      env: {
        ...process.env,
        VYUTPATTI_OCR_HOME: getVyutpattiOcrHome(),
      },
    });
    if (!fs.existsSync(outJson)) {
      throw new Error('雙引擎機器校勘未產出結果檔。');
    }
    return JSON.parse(fs.readFileSync(outJson, 'utf-8')) as DualCollateResult;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
  }
}

export interface CollationFeedbackLine {
  goldText: string;
  textA: string;
  textB: string;
  vertical: boolean;
  cropDataUrl?: string;
}

/**
 * Optionally saves scholar-adjudicated lines into a local private feedback directory
 * (`VYUTPATTI_OCR_FEEDBACK_DIR` or `~/.vyutpatti-ocr/adjudicated_feedback/`) for
 * future private continual fine-tuning. Never uploaded externally.
 */
export function saveCollationFeedback(params: {
  sourceName: string;
  lines: CollationFeedbackLine[];
}): { savedLines: number; feedbackDir: string } {
  const feedbackDir =
    process.env.VYUTPATTI_OCR_FEEDBACK_DIR ||
    path.join(getVyutpattiOcrHome(), 'adjudicated_feedback');
  const cropsDir = path.join(feedbackDir, 'crops');
  fs.mkdirSync(cropsDir, { recursive: true });

  const manifestPath = path.join(feedbackDir, 'manifest.jsonl');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeSrc = path.basename(params.sourceName || 'upload').replace(/[^\w.\-]/g, '_');

  let savedLines = 0;
  const rows: string[] = [];
  for (let i = 0; i < params.lines.length; i += 1) {
    const ln = params.lines[i];
    const gold = (ln.goldText || '').trim();
    if (!gold) continue;

    let cropRel = '';
    if (ln.cropDataUrl && ln.cropDataUrl.startsWith('data:image/png;base64,')) {
      const b64 = ln.cropDataUrl.slice('data:image/png;base64,'.length);
      const fname = `${stamp}_${safeSrc}_L${String(i + 1).padStart(3, '0')}.png`;
      fs.writeFileSync(path.join(cropsDir, fname), Buffer.from(b64, 'base64'));
      cropRel = `crops/${fname}`;
    }

    rows.push(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        source: safeSrc,
        image: cropRel,
        gold_text: gold,
        vyutpatti_v3_ocr: (ln.textA || '').trim(),
        mixocr_ocr: (ln.textB || '').trim(),
        vertical: Boolean(ln.vertical),
      }),
    );
    savedLines += 1;
  }

  if (rows.length > 0) {
    fs.appendFileSync(manifestPath, `${rows.join('\n')}\n`, 'utf-8');
  }

  return { savedLines, feedbackDir };
}
