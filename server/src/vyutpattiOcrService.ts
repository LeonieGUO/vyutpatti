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
  glyphCropDataUrl?: string;
}

export interface DualCollateLine {
  page: number;
  lineIndex: number;
  vertical: boolean;
  bbox: [number, number, number, number];
  pageWidth?: number;
  pageHeight?: number;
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
  hasLineHistV4: boolean;
  hasBilmV3: boolean;
  hasBilmV4: boolean;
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
  const lineMetaPath = path.join(home, 'line_v3', 'vyutpatti_line_v3.json');
  const hasLineV3 = fs.existsSync(lineMetaPath);
  const hasLineHistV4 = fs.existsSync(path.join(home, 'line_hist_v4', 'vyutpatti_line_hist_v4.json'));
  const hasBilmV4 = fs.existsSync(path.join(home, 'bilm_v4', 'vyutpatti_bilm_v4.json'));
  const hasBilmV3 = hasBilmV4 || fs.existsSync(path.join(home, 'bilm_v3', 'vyutpatti_bilm_v3.json'));
  const hasTableV3 = fs.existsSync(path.join(home, 'table_v3', 'tangut_phonology.json'));
  const installed = (hasLineV3 || hasLineHistV4) && hasGlyphV3;
  const mixocrAvailable = fs.existsSync(path.join(getFlagrainRepoDir(), 'web', 'app', 'engine.py'));
  let version = installed ? '3.0.0' : '';
  if (hasLineHistV4 || hasBilmV4) {
    version = '4.0.0';
  } else if (hasLineV3) {
    try {
      const meta = JSON.parse(fs.readFileSync(lineMetaPath, 'utf-8')) as { version?: string };
      if (typeof meta.version === 'string' && meta.version.includes('3.3')) {
        version = '3.3.0';
      } else if (typeof meta.version === 'string' && meta.version.includes('3.2')) {
        version = '3.2.0';
      } else if (typeof meta.version === 'string' && meta.version.includes('3.1')) {
        version = '3.1.0';
      }
    } catch {
      // ignore parse errors
    }
  }
  return {
    installed,
    ocrHome: home,
    hasGlyphV3,
    hasLineV3,
    hasLineHistV4,
    hasBilmV3,
    hasBilmV4,
    hasTableV3,
    mixocrAvailable,
    dualCollationReady: installed && mixocrAvailable,
    version,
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

export interface DualOcrTexLineInput {
  page?: number;
  vertical: boolean;
  bbox: [number, number, number, number];
  pageWidth?: number;
  pageHeight?: number;
  text: string;
}

/**
 * Exports dual-engine OCR lines (either raw or scholar-adjudicated) into a
 * layout-preserving standalone XeLaTeX document using `vyutpatti_tangut_ocr.tex_exporter`.
 */
export async function exportDualOcrLinesToTex(params: {
  sourceName: string;
  title?: string;
  layoutMode: 'flow' | 'absolute';
  glossPkg?: 'expex' | 'gb4e';
  tangutFont?: string;
  cjkFont?: string;
  mainFont?: string;
  standalone?: boolean;
  lines: DualOcrTexLineInput[];
}): Promise<string> {
  const pyBin = findVyutpattiPythonBin();
  const pageMap = new Map<number, DualOcrTexLineInput[]>();
  for (const ln of params.lines) {
    const pno = Number(ln.page) || 1;
    if (!pageMap.has(pno)) pageMap.set(pno, []);
    pageMap.get(pno)!.push(ln);
  }
  const pages = [...pageMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([pno, lns]) => {
      const first = lns[0];
      const maxX = Math.max(1000, ...lns.map((l) => l.bbox[2] || 0));
      const maxY = Math.max(1414, ...lns.map((l) => l.bbox[3] || 0));
      return {
        source: `${params.sourceName || 'plate'}#p${pno}`,
        vertical: Boolean(first?.vertical),
        width: first?.pageWidth || maxX,
        height: first?.pageHeight || maxY,
        lines: lns.map((l) => ({ bbox: l.bbox, text: l.text })),
      };
    });

  const payload = {
    pages,
    layout_mode: params.layoutMode,
    standalone: params.standalone !== false,
    config: {
      title: params.title || '',
      gloss_pkg: params.glossPkg === 'gb4e' ? 'gb4e' : 'expex',
      tangut_font: params.tangutFont || 'BabelStone Tangut Wenhai',
      cjk_font: params.cjkFont || 'Noto Serif CJK SC',
      main_font: params.mainFont || 'Charis SIL',
    },
  };

  const pyCode = [
    'import json, sys',
    'from vyutpatti_tangut_ocr.tex_exporter import TeXConfig, export_page_results_to_tex',
    'data = json.loads(sys.stdin.read())',
    'cfg = TeXConfig(**data["config"])',
    'print(export_page_results_to_tex(data["pages"], layout_mode=data["layout_mode"], standalone=data["standalone"], config=cfg))',
  ].join('\n');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti-tex-export-'));
  const inPath = path.join(tmpDir, 'payload.json');
  fs.writeFileSync(inPath, JSON.stringify(payload), 'utf-8');
  try {
    const { stdout } = await execFileAsync(
      pyBin,
      ['-c', `${pyCode.replace('sys.stdin.read()', `open(${JSON.stringify(inPath)}, encoding="utf-8").read()`)}`],
      {
        timeout: 30_000,
        maxBuffer: 20 * 1024 * 1024,
      },
    );
    return stdout;
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}
