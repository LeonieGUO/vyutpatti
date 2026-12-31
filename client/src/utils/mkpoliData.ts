// Tangut Handwriting Shape Engine (Vyutpatti Inverse-NLN + Zhang-Suen v2), Digital Wenhai Fanqie Chains & Rhyme Chart data loaders.
// Wenhai chain indexing & rhyme datasets incorporate mkpoli/tangut-input (MIT License, Copyright (c) 2026 mkpoli).

export const SHAPE_SIZE = 32;
const FIT = 30;
const PEN = 1.6;
const DIRECTIONS = 8;
const DIRECTION_WEIGHT = 1;
const CELLS = SHAPE_SIZE * SHAPE_SIZE;
const FAR = 255;
const TRUNCATE = 12;
const BLOCK = 4;
const DENSITY_BLEND = 0.5;
const OPEN_PITCH = 4;

export interface ShapeFaceSpec {
  key: string;
  labelZh: string;
  labelEn: string;
  file: string;
}

export const SHAPE_FACES: readonly ShapeFaceSpec[] = [
  { key: 'n4694-skel', labelZh: 'N4694 骨架', labelEn: 'N4694 Skeleton', file: 'vyutpatti-shapes-n4694-skel.bin.gz' },
  { key: 'noto-skel', labelZh: 'Noto 骨架', labelEn: 'Noto Skeleton', file: 'vyutpatti-shapes-noto-skel.bin.gz' },
  { key: 'n4694-ink', labelZh: 'N4694 輪廓', labelEn: 'N4694 Contour', file: 'vyutpatti-shapes-n4694-ink.bin.gz' },
  { key: 'noto-ink', labelZh: 'Noto 輪廓', labelEn: 'Noto Contour', file: 'vyutpatti-shapes-noto-ink.bin.gz' },
];

export type Stroke = [number, number][];

export interface ShapesBinary {
  size: number;
  chars: string[];
  masks: Uint8Array;
}

export interface ShapeIndex {
  chars: string[];
  fields: Uint8Array;
  inks: Uint16Array[];
  bins: Uint8Array[];
  blocks: Uint8Array[];
}

export interface ShapeHit {
  char: string;
  at: number;
  score: number;
  forward: number;
  backward: number;
  direction: number;
  stroke: number;
  block?: number;
}

import { webdataUrl } from '../generated/projectStats';

export interface TangutCharMeta {
  char: string;
  lfw: string;
  fc: string;
  gx: string;
  ghc: string;
  rhyme: string;
  group: string;
  en: string;
  zh: string;
}

export interface WenhaiHead {
  pos: string;
  char: string;
  ty: string | null;
  initial: string | null;
  rhyme: string | null;
  tr: string | null;
  grade: string | null;
  cycle: string | null;
  she: string | null;
  subcycle: string | null;
  fanqie: string | null;
  stated: boolean;
  via: string | null;
  mb: string | null;
}

export interface WenhaiChain {
  id: string;
  size: number;
  anchor: string;
  members: string[];
  evidence: string | null;
  junctions: string | null;
  cross: boolean;
  ty?: string;
  uppers?: string[];
  level?: string[];
  other?: string[];
  partial?: boolean;
}

export interface WenhaiChainWithGraph extends WenhaiChain {
  graph: 'initial' | 'rhyme';
}

export interface WenhaiUnresolved {
  graph: 'Initial' | 'Rhyme';
  base: string;
  fanqie: string;
  members: string[];
  status: string;
}

export interface WenhaiDoc {
  built: string;
  source: {
    name: string;
    subtitle?: string;
    author: string;
    version: string;
    published: string;
    doi?: string;
    url: string;
    licence: string;
    citation: string;
  };
  stats: {
    heads: number;
    characters: number;
    initial: number;
    rhyme: number;
    initialCross: number;
    rhymeCross: number;
    unresolved: number;
  };
  heads: WenhaiHead[];
  initial: WenhaiChain[];
  rhyme: WenhaiChain[];
  links: {
    initial: Record<string, [string, string, string, string, string][]>;
    rhyme: Record<string, [string, string, string, string, string][]>;
  };
  cross: { initial: string[]; rhyme: string[] };
  unresolved: WenhaiUnresolved[];
}

export interface WenhaiChainsIndex {
  doc: WenhaiDoc;
  chains: Map<string, WenhaiChainWithGraph>;
  heads: Map<string, WenhaiHead[]>;
  members: Map<string, { initial: Set<string>; rhyme: Set<string> }>;
}

export type RhymeRowTuple = [
  number | null,
  number | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
];

export interface RhymesDoc {
  built: string;
  source?: { name: string; author: string; url: string };
  columns: string[];
  chars: Record<string, RhymeRowTuple>;
}

export interface TongyinClass {
  roman: string;
  zh: string;
  en: string;
  tangut: string;
}

export const TONGYIN_CLASSES: readonly TongyinClass[] = [
  { roman: 'Ⅰ', zh: '重唇音', en: 'Bilabial', tangut: '𗠉𗙏𗊢𘈩𘄿' },
  { roman: 'Ⅱ', zh: '輕唇音', en: 'Labiodental', tangut: '𗠉𗙏𗥫𗍫𘄿' },
  { roman: 'Ⅲ', zh: '舌頭音', en: 'Alveolar', tangut: '𗢯𘁙𗙏𘕕𘄿' },
  { roman: 'Ⅳ', zh: '舌上音', en: 'Retroflex', tangut: '𗢯𗀔𗙏𗥃𘄿' },
  { roman: 'Ⅴ', zh: '牙音', en: 'Velar', tangut: '𘟗𗙏𗏁𘄿' },
  { roman: 'Ⅵ', zh: '齒頭音', en: 'Dental Sib.', tangut: '𘘄𘁙𗙏𗤁𘄿' },
  { roman: 'Ⅶ', zh: '正齒音', en: 'Palatal Sib.', tangut: '𘘄𗹑𗙏𗒹𘄿' },
  { roman: 'Ⅷ', zh: '喉音', en: 'Laryngeal', tangut: '𗍂𗙏𘉋𘄿' },
  { roman: 'Ⅸ', zh: '來日音', en: 'Liquid/Nasal', tangut: '𘚶𘞨𗙏𗢭𘄿' },
];

// ---------------------------------------------------------------------------
// Gzipped asset loader (magic-byte safe against transparent proxy decoding)
// ---------------------------------------------------------------------------

const pending = new Map<string, Promise<unknown>>();

function once<T>(key: string, loader: () => Promise<T>): Promise<T> {
  if (!pending.has(key)) {
    pending.set(
      key,
      loader().catch((err) => {
        pending.delete(key);
        throw err;
      }),
    );
  }
  return pending.get(key) as Promise<T>;
}

export async function readGzBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return bytes;
}

export async function readGzJson<T>(url: string): Promise<T> {
  const bytes = await readGzBytes(url);
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

// Optional IndexedDB cache for decompressed Vyutpatti v2 shape face binaries (instant repeat loads)
const IDB_NAME = 'vyutpatti-shapes-cache-v2';
const IDB_STORE = 'blobs';

function openShapeCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.addEventListener('upgradeneeded', () => {
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      });
      req.addEventListener('success', () => resolve(req.result));
      req.addEventListener('error', () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

async function idbGetBytes(key: string): Promise<Uint8Array | null> {
  const db = await openShapeCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.addEventListener('success', () => {
        const val = req.result;
        if (val instanceof Uint8Array) resolve(val);
        else if (val instanceof ArrayBuffer) resolve(new Uint8Array(val));
        else resolve(null);
      });
      req.addEventListener('error', () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

async function idbPutBytes(key: string, bytes: Uint8Array): Promise<void> {
  const db = await openShapeCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bytes, key);
      tx.addEventListener('complete', () => resolve());
      tx.addEventListener('error', () => resolve());
    } catch {
      resolve();
    }
  });
}

export const loadShapeFaceBytes = (file: string): Promise<Uint8Array> =>
  once(`vyutpatti:shape:${file}`, async () => {
    const cached = await idbGetBytes(file);
    if (cached && cached.byteLength > 1000) return cached;
    const fresh = await readGzBytes(`/webdata/vyutpatti-shapes/${file}`);
    void idbPutBytes(file, fresh);
    return fresh;
  });

export const loadStrokeCounts = (): Promise<Map<string, number>> =>
  once('mkpoli:strokes', async () => {
    const data = await readGzJson<{ values: Record<string, number> }>(webdataUrl('mkpoli/tangut-strokes.json.gz'));
    return new Map<string, number>(Object.entries(data.values || {}));
  });

export const loadTangutCharMeta = (): Promise<Map<string, TangutCharMeta>> =>
  once('mkpoli:charMeta', async () => {
    const res = await fetch(webdataUrl('tangut_chars.json'));
    if (!res.ok) return new Map();
    const rows = (await res.json()) as [string, string, string, string, string, string, string, string, string][];
    const map = new Map<string, TangutCharMeta>();
    for (const r of rows) {
      map.set(r[0], {
        char: r[0],
        lfw: r[1] || '',
        fc: r[2] || '',
        gx: r[3] || '',
        ghc: r[4] || '',
        rhyme: r[5] || '',
        group: r[6] || '',
        en: r[7] || '',
        zh: r[8] || '',
      });
    }
    return map;
  });

export const loadWenhaiChains = (): Promise<WenhaiChainsIndex> =>
  once('mkpoli:wenhai', async () => {
    const doc = await readGzJson<WenhaiDoc>(webdataUrl('mkpoli/tangut-wenhai.json.gz'));
    return indexWenhai(doc);
  });

export const loadRhymesBundle = (): Promise<{
  rhymes: RhymesDoc;
  gong: Record<string, string>;
  chinese: Record<string, [string, string?][]>;
  tibetan: Record<string, Record<string, [string, string][]>>;
}> =>
  once('mkpoli:rhymesBundle', async () => {
    const [rhymes, gongDoc, chineseDoc, tibetanDoc] = await Promise.all([
      readGzJson<RhymesDoc>(webdataUrl('mkpoli/tangut-rhymes.json.gz')),
      readGzJson<{ values: Record<string, string> }>(webdataUrl('mkpoli/tangut-gong-rhymes.json')).catch(() => ({ values: {} })),
      readGzJson<{ rhymes: Record<string, [string, string?][]> }>(webdataUrl('mkpoli/tangut-chinese-rhymes.json')).catch(() => ({ rhymes: {} })),
      readGzJson<{ cells: Record<string, Record<string, [string, string][]>> }>(webdataUrl('mkpoli/tangut-tibetan-rhymes.json')).catch(() => ({ cells: {} })),
    ]);
    return {
      rhymes,
      gong: gongDoc.values || {},
      chinese: chineseDoc.rhymes || {},
      tibetan: tibetanDoc.cells || {},
    };
  });

// ---------------------------------------------------------------------------
// Shape recognition algorithm (Chamfer + 8-dir + 4×4 block histogram)
// ---------------------------------------------------------------------------

export function parseShapes(bytes: Uint8Array): ShapesBinary {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as { size: number; chars: string };
  return { size: header.size, chars: [...header.chars], masks: bytes.subarray(4 + length) };
}

export function directionBin(dx: number, dy: number): number {
  let angle = Math.atan2(dy, dx);
  if (angle < 0) angle += Math.PI;
  return Math.min(DIRECTIONS - 1, Math.floor((angle / Math.PI) * DIRECTIONS));
}

export function inkDirections(grid: Uint8Array, ink: ArrayLike<number>): Uint8Array {
  const bins = new Uint8Array(ink.length);
  for (let k = 0; k < ink.length; k++) {
    const c = ink[k];
    const x = c % SHAPE_SIZE;
    const y = (c - x) / SHAPE_SIZE;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    let count = 0;
    for (let dy = -2; dy <= 2; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= SHAPE_SIZE) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= SHAPE_SIZE || !grid[ny * SHAPE_SIZE + nx]) continue;
        sxx += dx * dx;
        sxy += dx * dy;
        syy += dy * dy;
        count++;
      }
    }
    if (count < 3) {
      bins[k] = DIRECTIONS;
      continue;
    }
    const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    bins[k] = directionBin(Math.cos(angle), Math.sin(angle));
  }
  return bins;
}

export function distanceField(grid: Uint8Array): Uint8Array {
  const field = new Uint8Array(CELLS);
  for (let c = 0; c < CELLS; c++) field[c] = grid[c] ? 0 : FAR;
  for (let y = 0; y < SHAPE_SIZE; y++) {
    for (let x = 0; x < SHAPE_SIZE; x++) {
      const c = y * SHAPE_SIZE + x;
      let d = field[c];
      if (x > 0) d = Math.min(d, field[c - 1] + 2);
      if (y > 0) {
        d = Math.min(d, field[c - SHAPE_SIZE] + 2);
        if (x > 0) d = Math.min(d, field[c - SHAPE_SIZE - 1] + 3);
        if (x < SHAPE_SIZE - 1) d = Math.min(d, field[c - SHAPE_SIZE + 1] + 3);
      }
      field[c] = d;
    }
  }
  for (let y = SHAPE_SIZE - 1; y >= 0; y--) {
    for (let x = SHAPE_SIZE - 1; x >= 0; x--) {
      const c = y * SHAPE_SIZE + x;
      let d = field[c];
      if (x < SHAPE_SIZE - 1) d = Math.min(d, field[c + 1] + 2);
      if (y < SHAPE_SIZE - 1) {
        d = Math.min(d, field[c + SHAPE_SIZE] + 2);
        if (x < SHAPE_SIZE - 1) d = Math.min(d, field[c + SHAPE_SIZE + 1] + 3);
        if (x > 0) d = Math.min(d, field[c + SHAPE_SIZE - 1] + 3);
      }
      field[c] = Math.min(TRUNCATE, d);
    }
  }
  return field;
}

export function blockHistogram(bins: Uint8Array, ink: ArrayLike<number>): Uint8Array {
  const counts = new Uint8Array(BLOCK * BLOCK * DIRECTIONS);
  for (let k = 0; k < ink.length; k++) {
    const bin = bins[k];
    if (bin >= DIRECTIONS) continue;
    const c = ink[k];
    const x = c % SHAPE_SIZE;
    const y = (c - x) / SHAPE_SIZE;
    const bx = Math.min(BLOCK - 1, ((x * BLOCK) / SHAPE_SIZE) | 0);
    const by = Math.min(BLOCK - 1, ((y * BLOCK) / SHAPE_SIZE) | 0);
    const idx = (by * BLOCK + bx) * DIRECTIONS + bin;
    counts[idx] = Math.min(255, counts[idx] + 1);
  }
  return counts;
}

function similarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

export function indexShapes(shapes: ShapesBinary): ShapeIndex {
  const bytesPerChar = CELLS / 8;
  const fields = new Uint8Array(shapes.chars.length * CELLS);
  const inks: Uint16Array[] = [];
  const bins: Uint8Array[] = [];
  const blocks: Uint8Array[] = [];
  const grid = new Uint8Array(CELLS);

  for (let i = 0; i < shapes.chars.length; i++) {
    const packed = shapes.masks.subarray(i * bytesPerChar, (i + 1) * bytesPerChar);
    let count = 0;
    for (let c = 0; c < CELLS; c++) {
      grid[c] = (packed[c >> 3] >> (c & 7)) & 1;
      count += grid[c];
    }
    const ink = new Uint16Array(count);
    for (let c = 0, k = 0; c < CELLS; c++) if (grid[c]) ink[k++] = c;
    inks.push(ink);
    const directions = inkDirections(grid, ink);
    bins.push(directions);
    blocks.push(blockHistogram(directions, ink));
    fields.set(distanceField(grid), i * CELLS);
  }
  return { chars: shapes.chars, fields, inks, bins, blocks };
}

/** Light Chaikin midpoint smoothing to reduce mouse/trackpad jitter before direction-field extraction. */
export function smoothStrokes(strokes: Stroke[]): Stroke[] {
  return strokes.map((stroke) => {
    if (stroke.length < 3) return stroke;
    const out: Stroke = [stroke[0]];
    for (let i = 1; i < stroke.length - 1; i++) {
      const prev = stroke[i - 1];
      const cur = stroke[i];
      const next = stroke[i + 1];
      out.push([
        prev[0] * 0.2 + cur[0] * 0.6 + next[0] * 0.2,
        prev[1] * 0.2 + cur[1] * 0.6 + next[1] * 0.2,
      ]);
    }
    out.push(stroke[stroke.length - 1]);
    return out;
  });
}

function placeStrokes(
  strokes: Stroke[],
  width = PEN,
  options?: { partial?: boolean; canvasSize?: number },
): Stroke[] {
  const smoothed = smoothStrokes(strokes);
  const points = smoothed.flat();
  if (!points.length) return [];

  // Partial / fragment mode: preserve relative spatial coordinates on the pad instead of stretching a single radical across 32x32
  if (options?.partial && options.canvasSize && options.canvasSize > 0) {
    const pad = 1 + width / 2;
    const span = SHAPE_SIZE - pad * 2;
    const scale = span / options.canvasSize;
    return smoothed.map((stroke) =>
      stroke.map(([x, y]): [number, number] => [
        Math.max(0, Math.min(SHAPE_SIZE - 1, x * scale + pad)),
        Math.max(0, Math.min(SHAPE_SIZE - 1, y * scale + pad)),
      ]),
    );
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  const scale = (FIT - width) / Math.max(spanX, spanY);
  const offsetX = (SHAPE_SIZE - spanX * scale) / 2;
  const offsetY = (SHAPE_SIZE - spanY * scale) / 2;
  return smoothed.map((stroke) =>
    stroke.map(([x, y]): [number, number] => [(x - minX) * scale + offsetX, (y - minY) * scale + offsetY]),
  );
}

function pitchDensity(line: ArrayLike<number>): number[] {
  const runs: [number, number, number][] = [];
  let start: number | null = null;
  for (let i = 0; i < line.length; i++) {
    if (line[i] && start === null) start = i;
    else if (!line[i] && start !== null) {
      runs.push([start, i - 1, (start + i - 1) / 2]);
      start = null;
    }
  }
  if (start !== null) runs.push([start, line.length - 1, (start + line.length - 1) / 2]);
  const openPitch = OPEN_PITCH * line.length;
  const density = Array.from<number>({ length: line.length });
  for (let x = 0; x < line.length; x++) {
    let inside = -1;
    for (let i = 0; i < runs.length; i++) {
      if (runs[i][0] <= x && x <= runs[i][1]) {
        inside = i;
        break;
      }
    }
    let left: number | null = null;
    let right: number | null = null;
    if (inside >= 0) {
      if (inside > 0) left = runs[inside - 1][2];
      if (inside + 1 < runs.length) right = runs[inside + 1][2];
    } else {
      for (const run of runs) {
        if (run[2] < x) left = run[2];
        else if (run[2] > x) {
          right = run[2];
          break;
        }
      }
    }
    const pitch = left !== null && right !== null ? right - left : openPitch;
    density[x] = pitch ? 1 / pitch : 1;
  }
  return density;
}

function axisMap(weights: number[]): number[] {
  const n = weights.length;
  let denom = 0;
  for (let i = 0; i < n - 1; i++) denom += weights[i];
  const out = Array.from<number>({ length: n });
  if (!(denom > 0)) {
    for (let i = 0; i < n; i++) out[i] = i;
    return out;
  }
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const equalised = ((n - 1) * acc) / denom;
    out[i] = (1 - DENSITY_BLEND) * i + DENSITY_BLEND * equalised;
    if (i < n - 1) acc += weights[i];
  }
  return out;
}

function densityMaps(grid: Uint8Array): [number[], number[]] {
  const hx = Array.from<number>({ length: SHAPE_SIZE }).fill(0);
  const hy = Array.from<number>({ length: SHAPE_SIZE }).fill(0);
  const row = Array.from<number>({ length: SHAPE_SIZE });
  for (let y = 0; y < SHAPE_SIZE; y++) {
    for (let x = 0; x < SHAPE_SIZE; x++) row[x] = grid[y * SHAPE_SIZE + x];
    const density = pitchDensity(row);
    for (let x = 0; x < SHAPE_SIZE; x++) hx[x] += density[x];
  }
  const col = Array.from<number>({ length: SHAPE_SIZE });
  for (let x = 0; x < SHAPE_SIZE; x++) {
    for (let y = 0; y < SHAPE_SIZE; y++) col[y] = grid[y * SHAPE_SIZE + x];
    const density = pitchDensity(col);
    for (let y = 0; y < SHAPE_SIZE; y++) hy[y] += density[y];
  }
  return [axisMap(hx), axisMap(hy)];
}

function mapAt(p: number, map: number[]): number {
  const n = map.length;
  if (p <= 0) return map[0];
  if (p >= n - 1) return map[n - 1];
  const i = Math.floor(p);
  const t = p - i;
  return map[i] * (1 - t) + map[Math.min(n - 1, i + 1)] * t;
}

function cover(a: [number, number], b: [number, number], radius: number, visit: (cell: number) => void) {
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - radius));
  const x1 = Math.min(SHAPE_SIZE - 1, Math.ceil(Math.max(a[0], b[0]) + radius));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - radius));
  const y1 = Math.min(SHAPE_SIZE - 1, Math.ceil(Math.max(a[1], b[1]) + radius));
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const r2 = radius * radius;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const t = length ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / length)) : 0;
      const ex = a[0] + t * dx - px;
      const ey = a[1] + t * dy - py;
      if (ex * ex + ey * ey <= r2) visit(y * SHAPE_SIZE + x);
    }
  }
}

function walk(strokes: Stroke[], width: number, visit: (cell: number) => void) {
  const radius = width / 2;
  for (const stroke of strokes) {
    const path = stroke.length === 1 ? [stroke[0], stroke[0]] : stroke;
    for (let i = 1; i < path.length; i++) cover(path[i - 1], path[i], radius, visit);
  }
}

export function rasterizeStrokes(
  strokes: Stroke[],
  width = PEN,
  options?: { partial?: boolean; canvasSize?: number },
): Uint8Array {
  const placed = placeStrokes(strokes, width, options);
  const line = new Uint8Array(CELLS);
  walk(placed, 1, (cell) => {
    line[cell] = 1;
  });
  let ink = 0;
  for (let c = 0; c < CELLS; c++) ink += line[c];
  if (!ink) return line;
  // In partial mode, skip density equalization warp so spatial position stays faithful to the manuscript fragment
  if (options?.partial) {
    const out = new Uint8Array(CELLS);
    walk(placed, width, (cell) => {
      out[cell] = 1;
    });
    return out;
  }
  const [mx, my] = densityMaps(line);
  const warped = placed.map((stroke) =>
    stroke.map(([x, y]): [number, number] => [mapAt(x, mx), mapAt(y, my)]),
  );
  const out = new Uint8Array(CELLS);
  walk(warped, width, (cell) => {
    out[cell] = 1;
  });
  return out;
}

export function rankShapes(
  index: ShapeIndex,
  drawn: Uint8Array,
  options: {
    limit?: number;
    strokes?: number;
    strokeCounts?: Map<string, number>;
    strokeWeight?: number;
    directionWeight?: number;
    only?: (char: string) => boolean;
    rerankDepth?: number;
    rerankWeight?: number;
    partial?: boolean;
  } = {},
): ShapeHit[] {
  const {
    limit = 60,
    strokes = 0,
    strokeCounts,
    strokeWeight = 0.30,
    directionWeight = DIRECTION_WEIGHT,
    only,
    rerankDepth = 150,
    rerankWeight = 0.5,
    partial = false,
  } = options;
  const ink: number[] = [];
  for (let c = 0; c < CELLS; c++) if (drawn[c]) ink.push(c);
  if (!ink.length) return [];

  const field = distanceField(drawn);
  const drawnBins = inkDirections(drawn, ink);
  const directionFields: Uint8Array[] = [];
  for (let b = 0; b < DIRECTIONS; b++) {
    const grid = new Uint8Array(CELLS);
    for (let k = 0; k < ink.length; k++) if (drawnBins[k] === b) grid[ink[k]] = 1;
    directionFields.push(distanceField(grid));
  }

  const fwdWeight = partial ? 1.65 : 1.0;
  const bwdWeight = partial ? 0.14 : 1.0;
  const dirWeight = partial ? 0.65 : directionWeight;
  // Forgiving ±2 stroke tolerance curve; disabled for partial mode or early <4 strokes
  const applyStrokePenalty = !partial && strokes >= 4 && Boolean(strokeCounts);

  const scored: ShapeHit[] = [];
  for (let i = 0; i < index.chars.length; i++) {
    const char = index.chars[i];
    if (only && !only(char)) continue;
    const base = i * CELLS;
    let forward = 0;
    for (let k = 0; k < ink.length; k++) forward += index.fields[base + ink[k]];
    const glyph = index.inks[i];
    const bins = index.bins[i];
    let backward = 0;
    let direction = 0;
    let directed = 0;
    for (let k = 0; k < glyph.length; k++) {
      const c = glyph[k];
      backward += field[c];
      const bin = bins[k];
      if (bin < DIRECTIONS) {
        direction += directionFields[bin][c];
        directed++;
      }
    }
    const f = forward / ink.length;
    const b = backward / Math.max(1, glyph.length);
    const d = direction / Math.max(1, directed);
    const recordedStrokes = applyStrokePenalty ? strokeCounts?.get(char) : undefined;
    const rawDiff = recordedStrokes ? Math.abs(recordedStrokes - strokes) : 0;
    const s = rawDiff <= 2 ? 0 : rawDiff - 2;
    const score = fwdWeight * f + bwdWeight * b + dirWeight * d + strokeWeight * s;
    scored.push({ char, at: i, score, forward: f, backward: b, direction: d, stroke: s });
  }

  scored.sort((a, b) => a.score - b.score);
  if (!partial && rerankDepth > 0 && index.blocks) {
    const head = scored.slice(0, rerankDepth);
    const own = blockHistogram(drawnBins, ink);
    const scale = head[0]?.score || 1;
    for (const hit of head) {
      hit.block = 1 - similarity(own, index.blocks[hit.at]);
      hit.score = hit.score / scale + rerankWeight * hit.block;
    }
    head.sort((a, b) => a.score - b.score);
    scored.splice(0, rerankDepth, ...head);
  }
  return scored.slice(0, limit);
}

export function isTangutComponent(ch: string): boolean {
  const cp = ch.codePointAt(0) ?? 0;
  return cp >= 0x18800 && cp <= 0x18aff;
}

export function rankEveryFace(
  indexes: ShapeIndex[],
  mask: Uint8Array,
  options: {
    limit?: number;
    strokes?: number;
    strokeCounts?: Map<string, number>;
    includeComponents?: boolean;
    partial?: boolean;
  } = {},
): ShapeHit[] {
  const { limit = 60, strokes = 0, strokeCounts, includeComponents = false, partial = false } = options;
  const agg = new Map<string, { hit: ShapeHit; bestRank: number; rrf: number; votes: number }>();
  const only = includeComponents ? undefined : (ch: string) => !isComponentOrNull(ch);
  const RRF_K = 18;
  for (const face of indexes) {
    const hits = rankShapes(face, mask, { limit: 150, strokes, strokeCounts, only, partial });
    hits.forEach((hit, rank) => {
      const contrib = 1 / (RRF_K + rank);
      const known = agg.get(hit.char);
      if (!known) {
        agg.set(hit.char, { hit, bestRank: rank, rrf: contrib, votes: rank < 5 ? 1 : 0 });
      } else {
        known.rrf += contrib;
        if (rank < known.bestRank) {
          known.bestRank = rank;
          known.hit = hit;
        }
        if (rank < 5) known.votes++;
      }
    });
  }
  return [...agg.values()]
    .toSorted((a, b) => b.rrf - a.rrf || a.bestRank - b.bestRank || a.hit.score - b.hit.score)
    .slice(0, limit)
    .map((e) => e.hit);
}

function isComponentOrNull(ch: string): boolean {
  return isTangutComponent(ch);
}

// ---------------------------------------------------------------------------
// Digital Wenhai Fanqie Chains indexing
// ---------------------------------------------------------------------------

export const nodeChar = (node: string): string => [...node][0] ?? '';

export function indexWenhai(doc: WenhaiDoc): WenhaiChainsIndex {
  const chains = new Map<string, WenhaiChainWithGraph>();
  const members = new Map<string, { initial: Set<string>; rhyme: Set<string> }>();
  const graphs: ['initial' | 'rhyme', WenhaiChain[]][] = [
    ['initial', doc.initial],
    ['rhyme', doc.rhyme],
  ];
  for (const [graph, list] of graphs) {
    for (const chain of list) {
      chains.set(chain.id, { ...chain, graph });
      for (const node of chain.members) {
        const ch = nodeChar(node);
        const found = members.get(ch) ?? { initial: new Set<string>(), rhyme: new Set<string>() };
        found[graph].add(chain.id);
        members.set(ch, found);
      }
    }
  }
  const heads = new Map<string, WenhaiHead[]>();
  for (const head of doc.heads) {
    const ch = nodeChar(head.char);
    const list = heads.get(ch);
    if (list) list.push(head);
    else heads.set(ch, [head]);
  }
  return { doc, chains, heads, members };
}

export function chainsOf(
  wenhai: WenhaiChainsIndex,
  ch: string,
): { initial: WenhaiChainWithGraph[]; rhyme: WenhaiChainWithGraph[] } {
  const found = wenhai.members.get(ch);
  const pick = (graph: 'initial' | 'rhyme') =>
    [...(found?.[graph] ?? [])]
      .map((id) => wenhai.chains.get(id))
      .filter((c): c is WenhaiChainWithGraph => Boolean(c));
  return { initial: pick('initial'), rhyme: pick('rhyme') };
}

export function memberChars(chain: WenhaiChain): string[] {
  return [...new Set(chain.members.map(nodeChar))];
}

export function junctionLines(junctions: string | null): string[] {
  return junctions ? junctions.split(/;\s*/).filter(Boolean) : [];
}

export function classEvidence(evidence: string | null): { char: string; ty: string }[] {
  const rows: { char: string; ty: string }[] = [];
  for (const pair of evidence?.split(/;\s*/) ?? []) {
    const at = pair.lastIndexOf('=');
    if (at > 0) rows.push({ char: pair.slice(0, at), ty: pair.slice(at + 1) });
  }
  return rows;
}
