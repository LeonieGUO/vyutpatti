/* Vyutpatti Online — Tangut Handwriting Lookup (Vyutpatti Inverse-NLN + Zhang-Suen v2), Digital Wenhai Fanqie Chains & Tangut Rhyme Chart
 * Wenhai fanqie chain & rhyme datasets incorporate mkpoli/tangut-input (MIT License, Copyright (c) 2026 mkpoli).
 */
(function () {
  'use strict';

  const SIZE = 32;
  const FIT = 30;
  const PEN = 1.6;
  const DIRECTIONS = 8;
  const DIRECTION_WEIGHT = 1;
  const CELLS = SIZE * SIZE;
  const FAR = 255;
  const TRUNCATE = 12;
  const BLOCK = 4;
  const DENSITY_BLEND = 0.5;
  const OPEN_PITCH = 4;

  const SHAPE_FACES = [
    { key: 'n4694-skel', file: 'vyutpatti-shapes-n4694-skel.bin.gz' },
    { key: 'noto-skel', file: 'vyutpatti-shapes-noto-skel.bin.gz' },
    { key: 'n4694-ink', file: 'vyutpatti-shapes-n4694-ink.bin.gz' },
    { key: 'noto-ink', file: 'vyutpatti-shapes-noto-ink.bin.gz' },
  ];

  const TONGYIN_CLASSES = [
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
  const GROUPS = TONGYIN_CLASSES.map((c) => c.roman);
  const TONES = [1, 2, 4, 0];
  const PER_PAGE = 20;

  const isEn = () => document.documentElement.getAttribute('data-lang') === 'en';
  const t = (zh, en) => (isEn() ? en : zh);
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const pending = new Map();
  function once(key, fn) {
    if (!pending.has(key)) {
      pending.set(
        key,
        fn().catch((err) => {
          pending.delete(key);
          throw err;
        }),
      );
    }
    return pending.get(key);
  }

  async function readGzBytes(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    return bytes;
  }

  async function readGzJson(url) {
    const bytes = await readGzBytes(url);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  // IndexedDB cache for decompressed Vyutpatti v2 shape face binaries (instant repeat loads online)
  const IDB_NAME = 'vyutpatti-shapes-web-v2';
  const IDB_STORE = 'blobs';
  function openIdb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  async function idbGet(key) {
    const db = await openIdb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
        req.onsuccess = () => {
          const v = req.result;
          resolve(v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : null);
        };
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  async function idbPut(key, bytes) {
    const db = await openIdb();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(bytes, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch { resolve(); }
    });
  }

  const loadShapeBytes = (file) =>
    once('vyutpatti-shape:' + file, async () => {
      const cached = await idbGet(file);
      if (cached && cached.byteLength > 1000) return cached;
      const fresh = await readGzBytes('./webdata/vyutpatti-shapes/' + file);
      idbPut(file, fresh);
      return fresh;
    });
  const loadStrokes = () =>
    once('strokes', async () => {
      const d = await readGzJson('./webdata/mkpoli/tangut-strokes.json.gz');
      return new Map(Object.entries(d.values || {}));
    });
  const loadWenhai = () =>
    once('wenhai', async () => indexWenhai(await readGzJson('./webdata/mkpoli/tangut-wenhai.json.gz')));
  const loadRhymes = () =>
    once('rhymes', async () => {
      const [rhymes, gong, chinese, tibetan] = await Promise.all([
        readGzJson('./webdata/mkpoli/tangut-rhymes.json.gz'),
        readGzJson('./webdata/mkpoli/tangut-gong-rhymes.json').catch(() => ({ values: {} })),
        readGzJson('./webdata/mkpoli/tangut-chinese-rhymes.json').catch(() => ({ rhymes: {} })),
        readGzJson('./webdata/mkpoli/tangut-tibetan-rhymes.json').catch(() => ({ cells: {} })),
      ]);
      return {
        rhymes,
        gong: gong.values || {},
        chinese: chinese.rhymes || {},
        tibetan: tibetan.cells || {},
      };
    });

  /* ==================== 1. Shape Engine ==================== */
  function parseShapes(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const length = view.getUint32(0, true);
    const header = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length)));
    return { size: header.size, chars: [...header.chars], masks: bytes.subarray(4 + length) };
  }

  function directionBin(dx, dy) {
    let angle = Math.atan2(dy, dx);
    if (angle < 0) angle += Math.PI;
    return Math.min(DIRECTIONS - 1, Math.floor((angle / Math.PI) * DIRECTIONS));
  }

  function inkDirections(grid, ink) {
    const bins = new Uint8Array(ink.length);
    for (let k = 0; k < ink.length; k++) {
      const c = ink[k];
      const x = c % SIZE;
      const y = (c - x) / SIZE;
      let sxx = 0, sxy = 0, syy = 0, count = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= SIZE) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= SIZE || !grid[ny * SIZE + nx]) continue;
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

  function distanceField(grid) {
    const field = new Uint8Array(CELLS);
    for (let c = 0; c < CELLS; c++) field[c] = grid[c] ? 0 : FAR;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const c = y * SIZE + x;
        let d = field[c];
        if (x > 0) d = Math.min(d, field[c - 1] + 2);
        if (y > 0) {
          d = Math.min(d, field[c - SIZE] + 2);
          if (x > 0) d = Math.min(d, field[c - SIZE - 1] + 3);
          if (x < SIZE - 1) d = Math.min(d, field[c - SIZE + 1] + 3);
        }
        field[c] = d;
      }
    }
    for (let y = SIZE - 1; y >= 0; y--) {
      for (let x = SIZE - 1; x >= 0; x--) {
        const c = y * SIZE + x;
        let d = field[c];
        if (x < SIZE - 1) d = Math.min(d, field[c + 1] + 2);
        if (y < SIZE - 1) {
          d = Math.min(d, field[c + SIZE] + 2);
          if (x < SIZE - 1) d = Math.min(d, field[c + SIZE + 1] + 3);
          if (x > 0) d = Math.min(d, field[c + SIZE - 1] + 3);
        }
        field[c] = Math.min(TRUNCATE, d);
      }
    }
    return field;
  }

  function blockHistogram(bins, ink) {
    const counts = new Uint8Array(BLOCK * BLOCK * DIRECTIONS);
    for (let k = 0; k < ink.length; k++) {
      const bin = bins[k];
      if (bin >= DIRECTIONS) continue;
      const c = ink[k];
      const x = c % SIZE;
      const y = (c - x) / SIZE;
      const bx = Math.min(BLOCK - 1, ((x * BLOCK) / SIZE) | 0);
      const by = Math.min(BLOCK - 1, ((y * BLOCK) / SIZE) | 0);
      const idx = (by * BLOCK + bx) * DIRECTIONS + bin;
      counts[idx] = Math.min(255, counts[idx] + 1);
    }
    return counts;
  }

  function similarity(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    return na && nb ? dot / Math.sqrt(na * nb) : 0;
  }

  function indexShapes(shapes) {
    const bpc = CELLS / 8;
    const fields = new Uint8Array(shapes.chars.length * CELLS);
    const inks = [];
    const bins = [];
    const blocks = [];
    const grid = new Uint8Array(CELLS);
    for (let i = 0; i < shapes.chars.length; i++) {
      const packed = shapes.masks.subarray(i * bpc, (i + 1) * bpc);
      let count = 0;
      for (let c = 0; c < CELLS; c++) {
        grid[c] = (packed[c >> 3] >> (c & 7)) & 1;
        count += grid[c];
      }
      const ink = new Uint16Array(count);
      for (let c = 0, k = 0; c < CELLS; c++) if (grid[c]) ink[k++] = c;
      inks.push(ink);
      const dirs = inkDirections(grid, ink);
      bins.push(dirs);
      blocks.push(blockHistogram(dirs, ink));
      fields.set(distanceField(grid), i * CELLS);
    }
    return { chars: shapes.chars, fields, inks, bins, blocks };
  }

  function smoothStrokes(strokes) {
    return strokes.map((s) => {
      if (s.length < 3) return s;
      const out = [s[0]];
      for (let i = 1; i < s.length - 1; i++) {
        out.push([
          s[i - 1][0] * 0.2 + s[i][0] * 0.6 + s[i + 1][0] * 0.2,
          s[i - 1][1] * 0.2 + s[i][1] * 0.6 + s[i + 1][1] * 0.2,
        ]);
      }
      out.push(s[s.length - 1]);
      return out;
    });
  }

  function placeStrokes(strokes, width = PEN, opts) {
    const sm = smoothStrokes(strokes);
    const pts = sm.flat();
    if (!pts.length) return [];
    if (opts && opts.partial && opts.canvasSize > 0) {
      const pad = 1 + width / 2;
      const span = SIZE - pad * 2;
      const sc = span / opts.canvasSize;
      return sm.map((s) =>
        s.map(([x, y]) => [
          Math.max(0, Math.min(SIZE - 1, x * sc + pad)),
          Math.max(0, Math.min(SIZE - 1, y * sc + pad)),
        ]),
      );
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const spanX = Math.max(maxX - minX, 1e-6);
    const spanY = Math.max(maxY - minY, 1e-6);
    const scale = (FIT - width) / Math.max(spanX, spanY);
    const ox = (SIZE - spanX * scale) / 2;
    const oy = (SIZE - spanY * scale) / 2;
    return sm.map((s) => s.map(([x, y]) => [(x - minX) * scale + ox, (y - minY) * scale + oy]));
  }

  function pitchDensity(line) {
    const runs = [];
    let start = null;
    for (let i = 0; i < line.length; i++) {
      if (line[i] && start === null) start = i;
      else if (!line[i] && start !== null) {
        runs.push([start, i - 1, (start + i - 1) / 2]);
        start = null;
      }
    }
    if (start !== null) runs.push([start, line.length - 1, (start + line.length - 1) / 2]);
    const openPitch = OPEN_PITCH * line.length;
    const density = new Array(line.length);
    for (let x = 0; x < line.length; x++) {
      let inside = -1;
      for (let i = 0; i < runs.length; i++) {
        if (runs[i][0] <= x && x <= runs[i][1]) { inside = i; break; }
      }
      let left = null, right = null;
      if (inside >= 0) {
        if (inside > 0) left = runs[inside - 1][2];
        if (inside + 1 < runs.length) right = runs[inside + 1][2];
      } else {
        for (const r of runs) {
          if (r[2] < x) left = r[2];
          else if (r[2] > x) { right = r[2]; break; }
        }
      }
      const pitch = left !== null && right !== null ? right - left : openPitch;
      density[x] = pitch ? 1 / pitch : 1;
    }
    return density;
  }

  function axisMap(weights) {
    const n = weights.length;
    let denom = 0;
    for (let i = 0; i < n - 1; i++) denom += weights[i];
    const out = new Array(n);
    if (!(denom > 0)) {
      for (let i = 0; i < n; i++) out[i] = i;
      return out;
    }
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const eq = ((n - 1) * acc) / denom;
      out[i] = (1 - DENSITY_BLEND) * i + DENSITY_BLEND * eq;
      if (i < n - 1) acc += weights[i];
    }
    return out;
  }

  function densityMaps(grid) {
    const hx = new Array(SIZE).fill(0);
    const hy = new Array(SIZE).fill(0);
    const row = new Array(SIZE);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) row[x] = grid[y * SIZE + x];
      const d = pitchDensity(row);
      for (let x = 0; x < SIZE; x++) hx[x] += d[x];
    }
    const col = new Array(SIZE);
    for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y < SIZE; y++) col[y] = grid[y * SIZE + x];
      const d = pitchDensity(col);
      for (let y = 0; y < SIZE; y++) hy[y] += d[y];
    }
    return [axisMap(hx), axisMap(hy)];
  }

  function mapAt(p, map) {
    const n = map.length;
    if (p <= 0) return map[0];
    if (p >= n - 1) return map[n - 1];
    const i = Math.floor(p);
    const frac = p - i;
    return map[i] * (1 - frac) + map[Math.min(n - 1, i + 1)] * frac;
  }

  function cover(a, b, radius, visit) {
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - radius));
    const x1 = Math.min(SIZE - 1, Math.ceil(Math.max(a[0], b[0]) + radius));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - radius));
    const y1 = Math.min(SIZE - 1, Math.ceil(Math.max(a[1], b[1]) + radius));
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = dx * dx + dy * dy;
    const r2 = radius * radius;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const u = len ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / len)) : 0;
        const ex = a[0] + u * dx - px, ey = a[1] + u * dy - py;
        if (ex * ex + ey * ey <= r2) visit(y * SIZE + x);
      }
    }
  }

  function walk(strokes, width, visit) {
    const r = width / 2;
    for (const s of strokes) {
      const path = s.length === 1 ? [s[0], s[0]] : s;
      for (let i = 1; i < path.length; i++) cover(path[i - 1], path[i], r, visit);
    }
  }

  function rasterize(strokes, width = PEN, opts) {
    const placed = placeStrokes(strokes, width, opts);
    const line = new Uint8Array(CELLS);
    walk(placed, 1, (c) => { line[c] = 1; });
    let ink = 0;
    for (let c = 0; c < CELLS; c++) ink += line[c];
    if (!ink) return line;
    if (opts && opts.partial) {
      const out = new Uint8Array(CELLS);
      walk(placed, width, (c) => { out[c] = 1; });
      return out;
    }
    const [mx, my] = densityMaps(line);
    const warped = placed.map((s) => s.map(([x, y]) => [mapAt(x, mx), mapAt(y, my)]));
    const out = new Uint8Array(CELLS);
    walk(warped, width, (c) => { out[c] = 1; });
    return out;
  }

  function rankShapes(index, drawn, opts) {
    const { limit = 60, strokes = 0, strokeCounts, strokeWeight = 0.30, only, rerankDepth = 150, rerankWeight = 0.5, partial = false } = opts || {};
    const ink = [];
    for (let c = 0; c < CELLS; c++) if (drawn[c]) ink.push(c);
    if (!ink.length) return [];
    const field = distanceField(drawn);
    const drawnBins = inkDirections(drawn, ink);
    const dirFields = [];
    for (let b = 0; b < DIRECTIONS; b++) {
      const g = new Uint8Array(CELLS);
      for (let k = 0; k < ink.length; k++) if (drawnBins[k] === b) g[ink[k]] = 1;
      dirFields.push(distanceField(g));
    }
    const fwdW = partial ? 1.65 : 1.0;
    const bwdW = partial ? 0.14 : 1.0;
    const dirW = partial ? 0.65 : DIRECTION_WEIGHT;
    const useStroke = !partial && strokes >= 4 && Boolean(strokeCounts);
    const scored = [];
    for (let i = 0; i < index.chars.length; i++) {
      const ch = index.chars[i];
      if (only && !only(ch)) continue;
      const base = i * CELLS;
      let fwd = 0;
      for (let k = 0; k < ink.length; k++) fwd += index.fields[base + ink[k]];
      const glyph = index.inks[i];
      const bins = index.bins[i];
      let bwd = 0, dir = 0, directed = 0;
      for (let k = 0; k < glyph.length; k++) {
        const c = glyph[k];
        bwd += field[c];
        const bin = bins[k];
        if (bin < DIRECTIONS) { dir += dirFields[bin][c]; directed++; }
      }
      const f = fwd / ink.length;
      const b = bwd / Math.max(1, glyph.length);
      const d = dir / Math.max(1, directed);
      const rec = useStroke ? strokeCounts.get(ch) : 0;
      const diff = rec ? Math.abs(rec - strokes) : 0;
      const s = diff <= 2 ? 0 : diff - 2;
      scored.push({ char: ch, at: i, score: fwdW * f + bwdW * b + dirW * d + strokeWeight * s });
    }
    scored.sort((a, b) => a.score - b.score);
    if (!partial && rerankDepth > 0 && index.blocks) {
      const head = scored.slice(0, rerankDepth);
      const own = blockHistogram(drawnBins, ink);
      const scale = head[0]?.score || 1;
      for (const hit of head) {
        const block = 1 - similarity(own, index.blocks[hit.at]);
        hit.score = hit.score / scale + rerankWeight * block;
      }
      head.sort((a, b) => a.score - b.score);
      scored.splice(0, rerankDepth, ...head);
    }
    return scored.slice(0, limit);
  }

  const isComponent = (ch) => {
    const cp = ch.codePointAt(0) || 0;
    return cp >= 0x18800 && cp <= 0x18aff;
  };

  function rankEveryFace(indexes, mask, opts) {
    const { limit = 60, strokes = 0, strokeCounts, includeComponents = false, partial = false } = opts || {};
    const agg = new Map();
    const only = includeComponents ? null : (ch) => !isComponent(ch);
    const RRF_K = 18;
    for (const face of indexes) {
      rankShapes(face, mask, { limit: 150, strokes, strokeCounts, only, partial }).forEach((hit, rank) => {
        const contrib = 1 / (RRF_K + rank);
        const known = agg.get(hit.char);
        if (!known) agg.set(hit.char, { hit, bestRank: rank, rrf: contrib });
        else {
          known.rrf += contrib;
          if (rank < known.bestRank) { known.bestRank = rank; known.hit = hit; }
        }
      });
    }
    return [...agg.values()]
      .sort((a, b) => b.rrf - a.rrf || a.bestRank - b.bestRank || a.hit.score - b.hit.score)
      .slice(0, limit)
      .map((e) => e.hit);
  }

  /* ==================== 2. Handwriting Panel (Upgraded) ==================== */
  const HW_HIST_KEY = 'vyutpatti:web-hw-hist-v1';
  function loadHwHist() {
    try {
      const arr = JSON.parse(localStorage.getItem(HW_HIST_KEY) || '[]');
      return Array.isArray(arr) ? arr.slice(0, 12) : [];
    } catch { return []; }
  }
  function pushHwHist(ch) {
    DRAW.history = [ch, ...DRAW.history.filter((x) => x !== ch)].slice(0, 12);
    try { localStorage.setItem(HW_HIST_KEY, JSON.stringify(DRAW.history)); } catch {}
  }

  const DRAW = {
    strokes: [],
    redo: [],
    clearedBackup: null,
    current: null,
    useCount: true,
    includeComponents: false,
    partial: false,
    guide: 'nine', // nine | cross | none
    strokeFilter: 'all', // all | tight | loose
    compoundMode: false,
    buffer: '',
    traceUrl: null,
    traceOpacity: 0.38,
    showOverlay: true,
    lastMask: null,
    lastHits: [],
    inspectedChar: null,
    canvasCssSize: 300,
    history: loadHwHist(),
    indexes: [],
    strokeMap: new Map(),
    status: 'idle', // idle | loading | ready | failed
    loadedFaces: 0,
    charMap: null,
    container: null,
    keyBound: false,
  };

  function bindDrawGlobalKeys() {
    if (DRAW.keyBound) return;
    DRAW.keyBound = true;
    document.addEventListener('keydown', (e) => {
      if (!document.getElementById('mk-draw-canvas')) return;
      const tg = e.target;
      if (tg && tg.closest && tg.closest('input, textarea, select, [contenteditable]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey && DRAW.redo.length) { e.preventDefault(); window.VyutpattiMkpoli.drawRedo(); }
        else if (!e.shiftKey && DRAW.strokes.length) { e.preventDefault(); window.VyutpattiMkpoli.drawUndo(); }
      } else if (e.key === 'Escape' && DRAW.strokes.length) {
        e.preventDefault();
        window.VyutpattiMkpoli.drawClear();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[1-9]$/.test(e.key) && DRAW.lastHits.length) {
        const hit = DRAW.lastHits[Number(e.key) - 1];
        if (hit) {
          e.preventDefault();
          window.VyutpattiMkpoli.drawPick(hit.char);
        }
      }
    });
    document.addEventListener('paste', (e) => {
      if (!document.getElementById('mk-draw-canvas')) return;
      const tg = e.target;
      if (tg && tg.closest && tg.closest('input, textarea, [contenteditable]')) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            applyDrawTraceFile(f);
            break;
          }
        }
      }
    });
  }

  function applyDrawTraceFile(file) {
    if (!file || !file.type || !file.type.startsWith('image/')) return;
    if (DRAW.traceUrl) URL.revokeObjectURL(DRAW.traceUrl);
    DRAW.traceUrl = URL.createObjectURL(file);
    syncTraceUi();
  }

  function syncTraceUi() {
    const img = document.getElementById('mk-trace-img');
    const bar = document.getElementById('mk-trace-bar');
    if (img) {
      if (DRAW.traceUrl) {
        img.src = DRAW.traceUrl;
        img.style.display = 'block';
        img.style.opacity = String(DRAW.traceOpacity);
      } else {
        img.style.display = 'none';
        img.removeAttribute('src');
      }
    }
    if (bar) bar.style.display = DRAW.traceUrl ? 'flex' : 'none';
    const pct = document.getElementById('mk-trace-pct');
    if (pct) pct.textContent = Math.round(DRAW.traceOpacity * 100) + '%';
    const hint = document.getElementById('mk-draw-hint');
    if (hint) hint.style.display = DRAW.strokes.length || DRAW.current || DRAW.traceUrl ? 'none' : 'flex';
  }

  function syncCompoundUi() {
    const bar = document.getElementById('mk-compound-bar');
    if (!bar) return;
    bar.style.display = DRAW.compoundMode || DRAW.buffer.length ? 'flex' : 'none';
    const txt = document.getElementById('mk-compound-text');
    if (txt) {
      txt.innerHTML = DRAW.buffer
        ? `<span class="txg" style="font-size:20px;color:var(--text-primary);letter-spacing:0.06em;">${esc(DRAW.buffer)}</span>`
        : `<span style="font-size:11.5px;color:var(--text-muted);">${esc(t('點擊右側候選字可連續組詞並自動清板寫下一字', 'Click candidates to build a compound word'))}</span>`;
    }
  }

  function paintDrawInspector() {
    const box = document.getElementById('mk-draw-inspector');
    if (!box) return;
    const ch = DRAW.inspectedChar && DRAW.lastHits.some((h) => h.char === DRAW.inspectedChar)
      ? DRAW.inspectedChar
      : (DRAW.lastHits[0] ? DRAW.lastHits[0].char : null);
    if (!ch) {
      box.style.display = 'none';
      return;
    }
    box.style.display = 'flex';
    const m = DRAW.charMap?.get(ch);
    const rd = m ? m.gx || m.ghc || '' : '';
    const gl = m ? m.cn || m.en || '' : '';
    const st = DRAW.strokeMap.get(ch);
    const lfw = m && m.lfw ? `L${m.lfw}` : '';
    const fc = m && m.fc ? t(`四角 ${m.fc}`, `FC ${m.fc}`) : '';
    box.innerHTML = `
      <div class="mk-insp-glyph-box">
        <span class="txg" style="font-size:44px;line-height:1;color:var(--text-primary);">${esc(ch)}</span>
        <canvas id="mk-insp-ghost" width="32" height="32" class="mk-insp-ghost" style="display:${DRAW.showOverlay ? 'block' : 'none'};"></canvas>
      </div>
      <div style="min-width:0;flex:1;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
          ${rd ? `<span class="ipa" style="color:var(--accent);font-weight:600;font-size:13px;">${esc(rd)}</span>` : ''}
          ${lfw ? `<span class="micro-badge">${esc(lfw)}</span>` : ''}
          ${fc ? `<span style="font-size:10.5px;color:var(--text-muted);font-family:monospace;">${esc(fc)}</span>` : ''}
          ${st ? `<span style="font-size:10.5px;color:var(--text-muted);font-family:monospace;">${esc(t(st + ' 畫', st + ' str.'))}</span>` : ''}
        </div>
        <div style="font-size:12px;color:var(--text-primary);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(gl || 'U+' + ch.codePointAt(0).toString(16).toUpperCase())}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end;flex-shrink:0;">
        <button type="button" class="cta-pill" style="padding:3px 9px;font-size:11px;cursor:pointer;" onclick="window.VyutpattiMkpoli.drawPick('${esc(ch)}')">${esc(DRAW.compoundMode ? t('＋ 加入', '+ Add') : t('查詞 →', 'Lookup →'))}</button>
        <button type="button" class="mini-act" style="padding:2px 6px;font-size:10px;" onclick="window.VyutpattiMkpoli.drawToggleOverlay()">${esc(DRAW.showOverlay ? t('疊圖：開', 'Overlay: On') : t('疊圖：關', 'Overlay: Off'))}</button>
      </div>`;
    if (DRAW.showOverlay && DRAW.lastMask) {
      const gc = document.getElementById('mk-insp-ghost');
      if (gc) {
        const gctx = gc.getContext('2d');
        gctx.clearRect(0, 0, SIZE, SIZE);
        gctx.fillStyle = 'rgba(231, 201, 138, 0.42)';
        for (let y = 0; y < SIZE; y++) {
          for (let x = 0; x < SIZE; x++) {
            if (DRAW.lastMask[y * SIZE + x]) gctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
  }

  function startLoadingFaces() {
    if (DRAW.status !== 'idle') return;
    DRAW.status = 'loading';
    loadStrokes().then((m) => { DRAW.strokeMap = m; updateDrawResults(); }).catch(() => {});
    (async () => {
      try {
        const first = await loadShapeBytes(SHAPE_FACES[0].file);
        DRAW.indexes = [indexShapes(parseShapes(first))];
        DRAW.loadedFaces = 1;
        DRAW.status = 'ready';
        updateDrawStatus();
        updateDrawResults();
      } catch {
        DRAW.status = 'failed';
        updateDrawStatus();
        return;
      }
      for (const face of SHAPE_FACES.slice(1)) {
        try {
          const bytes = await loadShapeBytes(face.file);
          await new Promise((r) => setTimeout(r, 0));
          DRAW.indexes.push(indexShapes(parseShapes(bytes)));
          DRAW.loadedFaces++;
          updateDrawStatus();
          if (DRAW.strokes.length) updateDrawResults();
        } catch {
          // keep loaded faces
        }
      }
    })();
  }

  function updateDrawStatus() {
    const el = document.getElementById('mk-draw-status');
    if (!el) return;
    if (DRAW.status === 'loading') {
      el.textContent = t('載入模板…', 'Loading…');
      el.className = 'mk-badge is-warn';
    } else if (DRAW.status === 'failed') {
      el.textContent = t('載入失敗', 'Failed');
      el.className = 'mk-badge is-warn';
    } else {
      el.textContent = `${DRAW.loadedFaces}/${SHAPE_FACES.length}`;
      el.className = 'mk-badge is-ok';
    }
  }

  function paintDrawCanvas() {
    const canvas = document.getElementById('mk-draw-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    DRAW.canvasCssSize = rect.width;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const w = rect.width, h = rect.height, pad = 10;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#e7c98a';

    // 9-Palace + Rice diagonals | Cross | None
    if (DRAW.guide !== 'none') {
      ctx.save();
      ctx.strokeStyle = accent;
      ctx.globalAlpha = 0.16;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (DRAW.guide === 'nine') {
        ctx.moveTo(w / 3, pad); ctx.lineTo(w / 3, h - pad);
        ctx.moveTo((w * 2) / 3, pad); ctx.lineTo((w * 2) / 3, h - pad);
        ctx.moveTo(pad, h / 3); ctx.lineTo(w - pad, h / 3);
        ctx.moveTo(pad, (h * 2) / 3); ctx.lineTo(w - pad, (h * 2) / 3);
      } else {
        ctx.moveTo(w / 2, pad); ctx.lineTo(w / 2, h - pad);
        ctx.moveTo(pad, h / 2); ctx.lineTo(w - pad, h / 2);
      }
      ctx.stroke();
      if (DRAW.guide === 'nine') {
        ctx.globalAlpha = 0.09;
        ctx.setLineDash([3, 6]);
        ctx.beginPath();
        ctx.moveTo(pad, pad); ctx.lineTo(w - pad, h - pad);
        ctx.moveTo(w - pad, pad); ctx.lineTo(pad, h - pad);
        ctx.stroke();
      }
      ctx.restore();
    }

    const inkColor = getComputedStyle(canvas).color || '#f4efe6';
    const all = DRAW.current ? [...DRAW.strokes, DRAW.current] : DRAW.strokes;
    const lw = Math.max(4.2, w / 48);

    all.forEach((s, idx) => {
      if (!s.length) return;
      const isLastCommitted = !DRAW.current && idx === DRAW.strokes.length - 1 && DRAW.strokes.length > 1;
      ctx.save();
      ctx.strokeStyle = isLastCommitted ? accent : inkColor;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = lw;
      ctx.beginPath();
      if (s.length === 1) {
        ctx.moveTo(s[0][0], s[0][1]);
        ctx.lineTo(s[0][0] + 0.15, s[0][1]);
      } else if (s.length === 2) {
        ctx.moveTo(s[0][0], s[0][1]);
        ctx.lineTo(s[1][0], s[1][1]);
      } else {
        ctx.moveTo(s[0][0], s[0][1]);
        for (let i = 1; i < s.length - 1; i++) {
          ctx.quadraticCurveTo(s[i][0], s[i][1], (s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2);
        }
        ctx.lineTo(s[s.length - 1][0], s[s.length - 1][1]);
      }
      ctx.stroke();
      ctx.restore();
    });

    const hint = document.getElementById('mk-draw-hint');
    if (hint) hint.style.display = DRAW.strokes.length || DRAW.current || DRAW.traceUrl ? 'none' : 'flex';
    const cnt = document.getElementById('mk-draw-count');
    if (cnt) cnt.textContent = t(`${DRAW.strokes.length} 畫`, `${DRAW.strokes.length} str.`);
    const undoBtn = document.getElementById('mk-draw-undo');
    const redoBtn = document.getElementById('mk-draw-redo');
    const clearBtn = document.getElementById('mk-draw-clear');
    const restBtn = document.getElementById('mk-draw-restore');
    if (undoBtn) undoBtn.disabled = !DRAW.strokes.length;
    if (redoBtn) redoBtn.disabled = !DRAW.redo.length;
    if (clearBtn) clearBtn.disabled = !DRAW.strokes.length;
    if (restBtn) restBtn.style.display = !DRAW.strokes.length && DRAW.clearedBackup && DRAW.clearedBackup.length ? 'inline-flex' : 'none';
  }

  function updateDrawResults() {
    const out = document.getElementById('mk-draw-results');
    const filterEl = document.getElementById('mk-draw-filters');
    const histEl = document.getElementById('mk-draw-hist');
    if (histEl) {
      if (DRAW.history.length) {
        histEl.style.display = 'flex';
        histEl.innerHTML =
          `<span style="color:var(--text-muted);font-size:11px;">${esc(t('最近手寫：', 'Recent:'))}</span>` +
          DRAW.history
            .map((ch) => `<button type="button" class="mini-act txg" style="font-size:16px;padding:1px 7px;" onclick="window.VyutpattiMkpoli.drawPick('${esc(ch)}')">${esc(ch)}</button>`)
            .join('');
      } else {
        histEl.style.display = 'none';
      }
    }
    if (!out) return;
    if (!DRAW.strokes.length || DRAW.status !== 'ready' || !DRAW.indexes.length) {
      DRAW.lastHits = [];
      DRAW.lastMask = null;
      DRAW.inspectedChar = null;
      if (filterEl) filterEl.innerHTML = '';
      paintDrawInspector();
      out.innerHTML = `<div class="mk-empty">${esc(
        DRAW.status === 'loading'
          ? t('正在離線載入並索引 4 套西夏字形距離場模板…', 'Loading & indexing 4 Tangut shape faces…')
          : t('在左側畫板寫下筆畫，或按 ⌘V 貼上寫本字圖臨摹，此處將即時呈現 RRF 四字體融合候選（0 Token）。', 'Draw strokes or press ⌘V to paste a manuscript crop for RRF 4-face matching (0 Token).'),
      )}</div>`;
      return;
    }
    const mask = rasterize(DRAW.strokes, PEN, { partial: DRAW.partial, canvasSize: DRAW.canvasCssSize });
    DRAW.lastMask = mask;
    const raw = rankEveryFace(DRAW.indexes, mask, {
      limit: 60,
      strokes: DRAW.useCount ? DRAW.strokes.length : 0,
      strokeCounts: DRAW.strokeMap,
      includeComponents: DRAW.includeComponents,
      partial: DRAW.partial,
    });
    const hits =
      DRAW.strokeFilter === 'all' || DRAW.partial || DRAW.strokes.length < 3
        ? raw
        : raw.filter((h) => {
            const rec = DRAW.strokeMap.get(h.char);
            const tol = DRAW.strokeFilter === 'tight' ? 1 : 3;
            return !rec || Math.abs(rec - DRAW.strokes.length) <= tol;
          });
    DRAW.lastHits = hits;
    if (filterEl) {
      if (!DRAW.partial && DRAW.strokes.length >= 3) {
        filterEl.innerHTML = ['all', 'tight', 'loose']
          .map((f) => {
            const lbl = f === 'all' ? t(`全部 (${raw.length})`, `All (${raw.length})`) : f === 'tight' ? t('±1 畫', '±1 str.') : t('±3 畫', '±3 str.');
            return `<button type="button" class="mini-act ${DRAW.strokeFilter === f ? 'is-active' : ''}" style="padding:2px 7px;font-size:10.5px;" onclick="window.VyutpattiMkpoli.drawSetFilter('${f}')">${esc(lbl)}</button>`;
          })
          .join('');
      } else {
        filterEl.innerHTML = `<span class="mk-mono">Top ${hits.length}</span>`;
      }
    }
    paintDrawInspector();
    if (!hits.length) {
      out.innerHTML = `<div class="mk-empty">${esc(t('目前筆畫篩選下無候選，請切回「全部」。', 'No candidates in stroke filter — switch back to All.'))}</div>`;
      return;
    }
    out.innerHTML =
      `<div class="mk-cand-grid">` +
      hits
        .map((hit, idx) => {
          const m = DRAW.charMap?.get(hit.char);
          const rd = m ? m.gx || m.ghc || '' : '';
          const gl = m ? m.cn || m.en || '' : '';
          const st = DRAW.strokeMap.get(hit.char);
          const tip = [hit.char, rd ? `[${rd}]` : '', gl, st ? `${st}畫` : ''].filter(Boolean).join(' · ');
          return `<button type="button" class="mk-cand ${idx === 0 ? 'is-top' : ''}" title="${esc(tip)}" onmouseenter="window.VyutpattiMkpoli.drawInspect('${esc(hit.char)}')" onclick="window.VyutpattiMkpoli.drawPick('${esc(hit.char)}')">
            ${idx < 9 ? `<span class="mk-cand-num">${idx + 1}</span>` : ''}
            <span class="mk-cand-glyph txg">${esc(hit.char)}</span>
            ${rd ? `<span class="mk-cand-rd ipa">${esc(rd)}</span>` : ''}
            <span class="mk-cand-gl">${esc(gl || (st ? t(st + '畫', st + ' str.') : ''))}</span>
          </button>`;
        })
        .join('') +
      `</div>`;
  }

  function renderDraw(outEl, charMap) {
    DRAW.charMap = charMap || DRAW.charMap;
    DRAW.container = outEl;
    bindDrawGlobalKeys();
    startLoadingFaces();
    const guideLbl = DRAW.guide === 'nine' ? t('九宮格', '9-Grid') : DRAW.guide === 'cross' ? t('田字格', 'Cross') : t('無格', 'Blank');
    outEl.innerHTML = `
      <div class="mk-panel">
        <div id="mk-compound-bar" class="mk-compound-bar" style="display:none;">
          <div style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
            <span style="font-size:11px;font-weight:600;color:var(--accent);flex-shrink:0;">${esc(t('組詞暫存：', 'Compound:'))}</span>
            <span id="mk-compound-text" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            <button type="button" class="cta-pill" style="padding:3px 10px;font-size:11.5px;cursor:pointer;" onclick="window.VyutpattiMkpoli.drawLookupBuffer()">${esc(t('查複詞', 'Lookup'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiMkpoli.drawCopyBuffer(this)">${esc(t('複製', 'Copy'))}</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiMkpoli.drawBackspace()">⌫</button>
            <button type="button" class="mini-act" onclick="window.VyutpattiMkpoli.drawClearBuffer()">✕</button>
          </div>
        </div>
        <div class="mk-draw-grid">
          <div class="mk-pad-col">
            <div class="mk-row-between">
              <span class="mk-label">${esc(t('手寫畫板', 'Drawing Pad'))}</span>
              <span style="display:inline-flex;align-items:center;gap:6px;">
                <button type="button" id="mk-draw-guide-btn" class="mini-act" style="padding:1px 6px;font-size:10.5px;" onclick="window.VyutpattiMkpoli.drawCycleGuide()">${esc(guideLbl)}</button>
                <span id="mk-draw-count" class="mk-mono">${esc(t(DRAW.strokes.length + ' 畫', DRAW.strokes.length + ' str.'))}</span>
              </span>
            </div>
            <div id="mk-pad-drop" class="mk-pad-wrap">
              <img id="mk-trace-img" class="mk-trace-img" alt="" style="display:none;" />
              <canvas id="mk-draw-canvas" class="mk-pad-canvas"></canvas>
              <div id="mk-draw-hint" class="mk-pad-hint">
                <div>${esc(t('在此手寫西夏字', 'Draw a Tangut character here'))}</div>
                <small>${esc(t('支援滑鼠／觸控筆，或按 ⌘V 貼上寫本截圖臨摹', 'Mouse / stylus, or press ⌘V to paste a manuscript crop'))}</small>
              </div>
            </div>
            <div id="mk-trace-bar" class="mk-trace-bar" style="display:none;">
              <span>${esc(t('臨摹底圖', 'Underlay'))}</span>
              <input type="range" min="15" max="80" value="${Math.round(DRAW.traceOpacity * 100)}" oninput="window.VyutpattiMkpoli.drawSetTraceOpacity(this.value)" style="flex:1;" />
              <span id="mk-trace-pct" class="mk-mono">${Math.round(DRAW.traceOpacity * 100)}%</span>
              <button type="button" class="mini-act" style="padding:1px 6px;" onclick="window.VyutpattiMkpoli.drawClearTrace()">✕</button>
            </div>
            <div class="mk-toolbar">
              <button type="button" id="mk-draw-undo" class="mini-act" onclick="window.VyutpattiMkpoli.drawUndo()" title="⌘Z">↶ ${esc(t('復原', 'Undo'))}</button>
              <button type="button" id="mk-draw-redo" class="mini-act" onclick="window.VyutpattiMkpoli.drawRedo()" title="⌘⇧Z">↷</button>
              <button type="button" id="mk-draw-clear" class="mini-act" onclick="window.VyutpattiMkpoli.drawClear()" title="Esc">✕ ${esc(t('清空', 'Clear'))}</button>
              <button type="button" id="mk-draw-restore" class="mini-act" style="display:none;color:var(--accent);border-color:var(--border-accent);" onclick="window.VyutpattiMkpoli.drawRestore()">↺ ${esc(t('恢復畫稿', 'Restore'))}</button>
              <label class="mini-act" style="cursor:pointer;" title="${esc(t('上傳或按 ⌘V 貼上寫本字圖墊底臨摹', 'Upload or ⌘V paste tracing underlay'))}">
                ${esc(t('臨摹圖', 'Trace'))}
                <input type="file" accept="image/*" style="display:none;" onchange="window.VyutpattiMkpoli.drawLoadTrace(this)" />
              </label>
              <span id="mk-draw-status" class="mk-badge"></span>
            </div>
            <div class="lang-seg" style="display:grid;grid-template-columns:1fr 1fr;">
              <button type="button" id="mk-mode-full" class="${!DRAW.partial ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.drawSetPartial(false)">${esc(t('整字辨識', 'Full Char'))}</button>
              <button type="button" id="mk-mode-part" class="${DRAW.partial ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.drawSetPartial(true)">${esc(t('殘字／局部', 'Partial'))}</button>
            </div>
            <div class="mk-checks">
              <label><input type="checkbox" ${DRAW.compoundMode ? 'checked' : ''} onchange="window.VyutpattiMkpoli.drawOpt('compoundMode', this.checked)"> <span>${esc(t('連續組詞模式（點字自動清板寫下一字）', 'Multi-char compound mode'))}</span></label>
              <label><input type="checkbox" ${DRAW.useCount ? 'checked' : ''} onchange="window.VyutpattiMkpoli.drawOpt('useCount', this.checked)"> <span>${esc(t('筆畫容差加權（±2 畫內免罰，4 畫起生效）', 'Forgiving stroke weighting (±2 free)'))}</span></label>
              <label><input type="checkbox" ${DRAW.includeComponents ? 'checked' : ''} onchange="window.VyutpattiMkpoli.drawOpt('includeComponents', this.checked)"> <span>${esc(t('包含西夏部件（U+18800–18AFF）', 'Include Tangut components'))}</span></label>
            </div>
          </div>
          <div class="mk-res-col">
            <div class="mk-row-between">
              <span class="mk-label">${esc(t('候選西夏字（點擊或按 1–9 查詞）', 'Candidates (Click or press 1–9)'))}</span>
              <span id="mk-draw-filters" style="display:inline-flex;align-items:center;gap:4px;"></span>
            </div>
            <div id="mk-draw-inspector" class="mk-draw-inspector" style="display:none;"></div>
            <div id="mk-draw-results"></div>
            <div id="mk-draw-hist" class="mk-draw-hist" style="display:none;"></div>
          </div>
        </div>
        <div class="mk-foot">
          <span>${esc(t('手寫辨識引擎採用 Vyutpatti 自研 64×64 逆向非線性密度歸一化（Inverse-NLN）＋ Zhang-Suen 中軸骨架四模態模板、RRF 融合排名、筆畫容差與殘字局部模式（字形源自開源字體 Noto Serif Tangut & Tangut N4694）。', 'Vyutpatti 64×64 Inverse-NLN + Zhang-Suen 4-mode templates, RRF fusion, stroke tolerance & partial mode (open-source fonts: Noto Serif Tangut & Tangut N4694).'))}</span>
          <a href="https://tangut.mkpo.li/draw" target="_blank" rel="noopener">tangut.mkpo.li/draw ↗</a>
        </div>
      </div>`;

    const padDrop = document.getElementById('mk-pad-drop');
    if (padDrop) {
      padDrop.addEventListener('dragover', (e) => e.preventDefault());
      padDrop.addEventListener('drop', (e) => {
        e.preventDefault();
        const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) applyDrawTraceFile(f);
      });
    }

    const canvas = document.getElementById('mk-draw-canvas');
    const getPt = (e) => {
      const r = canvas.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !e.isPrimary || DRAW.current) return;
      canvas.setPointerCapture(e.pointerId);
      DRAW.current = [getPt(e)];
      paintDrawCanvas();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!DRAW.current) return;
      const pt = getPt(e);
      const last = DRAW.current[DRAW.current.length - 1];
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 2.2) return;
      DRAW.current.push(pt);
      paintDrawCanvas();
    });
    const endStroke = () => {
      if (!DRAW.current) return;
      DRAW.strokes.push(DRAW.current);
      DRAW.current = null;
      DRAW.redo = [];
      DRAW.clearedBackup = null;
      paintDrawCanvas();
      updateDrawResults();
    };
    canvas.addEventListener('pointerup', endStroke);
    canvas.addEventListener('pointercancel', endStroke);
    canvas.addEventListener('lostpointercapture', endStroke);

    syncTraceUi();
    syncCompoundUi();
    updateDrawStatus();
    paintDrawCanvas();
    updateDrawResults();
  }

  /* ==================== 3. Digital Wenhai Fanqie Chains ==================== */
  const nodeChar = (n) => [...n][0] || '';

  function indexWenhai(doc) {
    const chains = new Map();
    const members = new Map();
    const heads = new Map();
    for (const [graph, list] of [['initial', doc.initial], ['rhyme', doc.rhyme]]) {
      for (const c of list) {
        chains.set(c.id, Object.assign({}, c, { graph }));
        for (const n of c.members) {
          const ch = nodeChar(n);
          let m = members.get(ch);
          if (!m) { m = { initial: new Set(), rhyme: new Set() }; members.set(ch, m); }
          m[graph].add(c.id);
        }
      }
    }
    for (const h of doc.heads) {
      const ch = nodeChar(h.char);
      const arr = heads.get(ch);
      if (arr) arr.push(h); else heads.set(ch, [h]);
    }
    return { doc, chains, heads, members };
  }

  function memberChars(chain) {
    return [...new Set(chain.members.map(nodeChar))];
  }

  function classEvidence(ev) {
    const rows = [];
    for (const pair of (ev || '').split(/;\s*/)) {
      const at = pair.lastIndexOf('=');
      if (at > 0) rows.push({ char: pair.slice(0, at), ty: pair.slice(at + 1) });
    }
    return rows;
  }

  const CHAINS = {
    index: null,
    graph: 'initial',
    query: '',
    onlyCross: false,
    reading: 'gx',
    openId: null,
    expandedLinks: new Set(),
    charMap: null,
    container: null,
  };

  function getChainReading(ch) {
    if (CHAINS.reading === 'mb') {
      const h = CHAINS.index?.heads.get(ch)?.[0];
      return h?.mb || CHAINS.charMap?.get(ch)?.gx || '';
    }
    const m = CHAINS.charMap?.get(ch);
    if (!m) return CHAINS.index?.heads.get(ch)?.[0]?.mb || '';
    return CHAINS.reading === 'gx' ? m.gx || m.ghc || '' : m.ghc || m.gx || '';
  }

  async function renderChains(outEl, charMap) {
    CHAINS.charMap = charMap || CHAINS.charMap;
    CHAINS.container = outEl;
    if (!CHAINS.index) {
      outEl.innerHTML = `<div class="mk-panel"><div class="mk-empty">${esc(t('正在載入《數位文海》反切鏈資料…', 'Loading Digital Wenhai fanqie chains…'))}</div></div>`;
      try {
        CHAINS.index = await loadWenhai();
      } catch (err) {
        outEl.innerHTML = `<div class="mk-panel"><div class="mk-empty">Error: ${esc(err.message)}</div></div>`;
        return;
      }
    }
    paintChains();
  }

  function paintChains() {
    const outEl = CHAINS.container;
    const idx = CHAINS.index;
    if (!outEl || !idx) return;

    const q = CHAINS.query.trim();
    const typed = [...q].filter((c) => (c.codePointAt(0) || 0) >= 0x17000);
    const all = [...idx.chains.values()].filter((c) => c.graph === CHAINS.graph);
    let shown = all;
    if (q) {
      if (typed.length) {
        const target = typed[0];
        shown = shown.filter((c) => c.members.some((m) => nodeChar(m) === target));
      } else {
        const up = q.toUpperCase();
        shown = shown.filter(
          (c) => c.id.toUpperCase().startsWith(up) || (c.ty && c.ty.toUpperCase().includes(up)) || (c.level && c.level.some((r) => r.includes(q))),
        );
      }
    }
    if (CHAINS.onlyCross) shown = shown.filter((c) => c.cross);

    let ownHtml = '';
    if (typed.length === 1) {
      const mem = idx.members.get(typed[0]);
      const ids = [...(mem?.initial || []), ...(mem?.rhyme || [])];
      if (ids.length) {
        ownHtml = `<div class="mk-own-strip">
          <span class="txg" style="font-size:22px;">${esc(typed[0])}</span>
          <span style="color:var(--text-muted);">${esc(t('所屬反切鏈：', 'Belongs to:'))}</span>
          ${ids
            .map((id) => {
              const c = idx.chains.get(id);
              const sub = c.graph === 'initial' ? c.ty || '—' : (c.level || []).join('·') || '—';
              return `<button type="button" class="mini-act is-active" onclick="window.VyutpattiMkpoli.jumpChain('${esc(id)}')">${esc(id)} (${esc(sub)})</button>`;
            })
            .join('')}
        </div>`;
      }
    }

    const listHtml = shown.length
      ? `<div class="mk-chain-list">${shown
          .map((c) => {
            const isOpen = CHAINS.openId === c.id;
            const chars = memberChars(c);
            const preview = chars.filter((m) => m !== c.anchor).slice(0, 12).join('') + (chars.length > 13 ? '…' : '');
            let bodyHtml = '';
            if (isOpen) {
              const tiles = chars
                .map((ch) => {
                  const rd = getChainReading(ch);
                  const cm = CHAINS.charMap?.get(ch);
                  const gl = cm ? [cm.cn, cm.en].filter(Boolean).join(' · ') : '';
                  return `<button type="button" class="mk-mem-tile" title="${esc([ch, rd ? `[${rd}]` : '', gl].filter(Boolean).join(' · '))}" onclick="window.VyutpattiWeb.lookup('${esc(ch)}')">
                    <span class="txg">${esc(ch)}</span>${rd ? `<small class="ipa">${esc(rd)}</small>` : ''}
                  </button>`;
                })
                .join('');

              let evHtml = '';
              if (c.graph === 'initial' && c.uppers?.length) {
                const ev = classEvidence(c.evidence);
                evHtml = `<div class="mk-subsec"><div class="mk-sublbl">${esc(t('反切上字與《同音》聲類證據', 'Upper Spellers & Tongyin Class Evidence'))}</div><div class="mk-chip-row">${c.uppers
                  .map((u) => {
                    const ty = ev.find((r) => r.char === u)?.ty || '';
                    return `<button type="button" class="mini-act" onclick="window.VyutpattiWeb.lookup('${esc(u)}')"><span class="txg" style="font-size:17px;">${esc(u)}</span>${ty ? ` <span class="mk-mono" style="color:var(--accent);">${esc(ty)}</span>` : ''}</button>`;
                  })
                  .join('')}</div></div>`;
              } else if (c.graph === 'rhyme' && (c.level?.length || c.other?.length)) {
                evHtml = `<div class="mk-subsec"><div class="mk-sublbl">${esc(t('關聯韻目', 'Associated Rhymes'))}</div><div class="mk-chip-row">${(c.level || [])
                  .map((r) => `<span class="mk-tag is-gold">${esc(r)}</span>`)
                  .join('')}${(c.other || []).map((r) => `<span class="mk-tag">${esc(r)}</span>`).join('')}</div></div>`;
              }

              const jLines = (c.junctions || '').split(/;\s*/).filter(Boolean);
              const juncHtml = jLines.length
                ? `<div class="mk-subsec"><div class="mk-sublbl" style="color:#f5b95b;">${esc(t('跨類／跨韻交會節點', 'Crossing Junctions'))}</div><ul class="mk-junc-list txg">${jLines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>`
                : '';

              const links = idx.doc.links[c.graph][c.id] || [];
              const allShown = CHAINS.expandedLinks.has(c.id) || links.length <= 24;
              const visLinks = allShown ? links : links.slice(0, 24);
              const linksHtml = links.length
                ? `<div class="mk-subsec"><div class="mk-sublbl">${esc(t(`直接反切聯結（${links.length} 條）`, `Direct Fanqie Links (${links.length})`))}</div>
                  <div class="mk-links-grid">${visLinks
                    .map(([a, b, rel, base, gov]) => {
                      const relTxt =
                        rel === 'co-governed'
                          ? t(`同為小韻 ${base} 所轄`, `co-governed at ${base}`)
                          : rel === 'upper speller'
                            ? t(`作 ${base} 反切上字`, `upper speller at ${base}`)
                            : t(`作 ${base} 反切下字`, `lower speller at ${base}`);
                      return `<div class="mk-link-row">
                        <button type="button" class="mk-link-ch txg" onclick="window.VyutpattiWeb.lookup('${esc(nodeChar(a))}')">${esc(a)}</button>
                        <span style="color:var(--text-muted);">—</span>
                        <button type="button" class="mk-link-ch txg" onclick="window.VyutpattiWeb.lookup('${esc(nodeChar(b))}')">${esc(b)}</button>
                        <span class="mk-link-meta">${esc(relTxt + (gov ? ` (${gov})` : ''))}</span>
                      </div>`;
                    })
                    .join('')}</div>
                  ${!allShown ? `<button type="button" class="mk-more-btn" onclick="window.VyutpattiMkpoli.expandLinks('${esc(c.id)}')">${esc(t(`展開全部 ${links.length} 條聯結…`, `Show all ${links.length} links…`))}</button>` : ''}
                </div>`
                : '';

              bodyHtml = `<div class="mk-chain-body"><div class="mk-mem-grid">${tiles}</div>${evHtml}${juncHtml}${linksHtml}</div>`;
            }

            return `<div class="mk-chain-item ${isOpen ? 'is-open' : ''}">
              <button type="button" class="mk-chain-head" onclick="window.VyutpattiMkpoli.toggleChain('${esc(c.id)}')">
                <span class="mk-chain-id"><strong class="mk-mono">${esc(c.id)}</strong> <small>${esc(c.graph === 'initial' ? c.ty || '—' : (c.level || []).join('·') || '—')}</small></span>
                <span class="mk-chain-anchor txg">${esc(c.anchor)}</span>
                <span class="mk-chain-prev txg">${esc(preview)}</span>
                ${c.cross ? `<span class="mk-tag is-warn">${esc(c.graph === 'initial' ? t('跨聲類', 'Cross') : t('跨韻目', 'Cross'))}</span>` : '<span></span>'}
                <span class="mk-mono" style="text-align:right;color:var(--text-muted);">${c.size}</span>
                <span style="color:var(--text-muted);">${isOpen ? '▾' : '▸'}</span>
              </button>
              ${bodyHtml}
            </div>`;
          })
          .join('')}</div>`
      : `<div class="mk-empty">${esc(t('查無符合條件的反切鏈。', 'No matching fanqie chains found.'))}</div>`;

    const unresolvedHtml = idx.doc.unresolved?.length
      ? `<details class="mk-details"><summary>${esc(t(`未定歸類反切組（${idx.doc.unresolved.length} 組）`, `Unresolved Fanqie Sets (${idx.doc.unresolved.length})`))}</summary><div class="mk-unres-list">${idx.doc.unresolved
          .map(
            (u) => `<div class="mk-unres-row">
            <span class="mk-mono" style="color:var(--accent);">${esc(u.graph === 'Initial' ? t('聲母', 'Initial') : t('韻母', 'Rhyme'))} · ${esc(u.base)}</span>
            <span class="txg" style="font-size:18px;">${esc(u.fanqie)}</span>
            <span>${u.members.map((m) => `<button type="button" class="mk-link-ch txg" onclick="window.VyutpattiWeb.lookup('${esc(m)}')">${esc(m)}</button>`).join(' ')}</span>
            <div class="mk-unres-note">${esc(u.status)}</div>
          </div>`,
          )
          .join('')}</div></details>`
      : '';

    outEl.innerHTML = `
      <div class="mk-panel">
        <div class="mk-toolbar">
          <div class="apple-seg">
            <button type="button" class="${CHAINS.graph === 'initial' ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.setChainGraph('initial')">${esc(t('聲母反切鏈', 'Initial Chains'))} <span class="mk-mono">${idx.doc.stats.initial}</span></button>
            <button type="button" class="${CHAINS.graph === 'rhyme' ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.setChainGraph('rhyme')">${esc(t('韻母反切鏈', 'Rhyme Chains'))} <span class="mk-mono">${idx.doc.stats.rhyme}</span></button>
          </div>
          <input id="mk-chains-q" class="glass-input txg" style="flex:1;min-width:190px;max-width:340px;padding:6px 10px;font-size:12.5px;" type="search" value="${esc(CHAINS.query)}" placeholder="${esc(t('輸入西夏字、鏈號（I-01 / R-001）或韻目…', 'Tangut char, chain ID (I-01 / R-001), or rhyme…'))}" oninput="window.VyutpattiMkpoli.setChainQuery(this.value)" />
          <button type="button" class="mini-act ${CHAINS.onlyCross ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.toggleChainCross()">${esc(
            CHAINS.graph === 'initial'
              ? t(`僅看跨聲類 (${idx.doc.stats.initialCross})`, `Cross-class (${idx.doc.stats.initialCross})`)
              : t(`僅看跨韻目 (${idx.doc.stats.rhymeCross})`, `Cross-rhyme (${idx.doc.stats.rhymeCross})`),
          )}</button>
          <select class="glass-select" style="padding:5px 8px;font-size:11.5px;margin-left:auto;" onchange="window.VyutpattiMkpoli.setChainReading(this.value)">
            <option value="gx" ${CHAINS.reading === 'gx' ? 'selected' : ''}>GX2024.11 (龔勳)</option>
            <option value="ghc" ${CHAINS.reading === 'ghc' ? 'selected' : ''}>GHC (龔煌城)</option>
            <option value="mb" ${CHAINS.reading === 'mb' ? 'selected' : ''}>MB (Beaudouin)</option>
          </select>
        </div>
        ${ownHtml}
        <div class="mk-row-between" style="font-size:11.5px;color:var(--text-muted);">
          <span>${esc(t(`共 ${shown.length} 條反切鏈（《數位文海》收錄 ${idx.doc.stats.heads} 字頭 · ${idx.doc.stats.characters} 字形）`, `${shown.length} chains shown (${idx.doc.stats.heads} heads · ${idx.doc.stats.characters} glyphs)`))}</span>
          <span>${esc(t('點擊成員字形即刻跳轉辭書查詢', 'Click any glyph to lookup'))}</span>
        </div>
        ${listHtml}
        ${unresolvedHtml}
        <div class="mk-foot">
          <span>${esc(t('資料源自 The Digital Wenhai（Beaudouin 2026，CC BY 4.0）與 mkpoli/tangut-input（MIT）。', 'Data from The Digital Wenhai (Beaudouin 2026, CC BY 4.0) via mkpoli/tangut-input (MIT).'))}</span>
          <a href="https://tangut.mkpo.li/chains" target="_blank" rel="noopener">tangut.mkpo.li/chains ↗</a>
        </div>
      </div>`;
  }

  /* ==================== 4. Tangut Rhyme Chart ==================== */
  const toneOff = (r) => r.replace(/[¹²³⁴⁵⁰?\d]+$/g, '');
  const initialOf = (r) => /^[^aeiouəɨɐɛɔɑ]+/i.exec(toneOff(r))?.[0] || '';
  const toneLabel = (tone) =>
    tone === 1 ? t('平聲', 'Level') : tone === 2 ? t('上聲', 'Rising') : tone === 4 ? t('入聲', 'Entering') : t('未詳', 'Unknown');

  const CHART = {
    bundle: null,
    mode: 'rhyme', // rhyme | spelling
    adjacent: true,
    toneFilter: 'all',
    filter: '',
    reading: 'gx',
    showTibetan: true,
    openedChineseKey: null,
    spellingPage: 0,
    spellingSearch: '',
    charMap: null,
    container: null,
  };

  async function renderChart(outEl, charMap) {
    CHART.charMap = charMap || CHART.charMap;
    CHART.container = outEl;
    if (!CHART.bundle) {
      outEl.innerHTML = `<div class="mk-panel"><div class="mk-empty">${esc(t('正在載入西夏韻圖與九聲類音韻表…', 'Loading Tangut Rhyme Chart…'))}</div></div>`;
      try {
        CHART.bundle = await loadRhymes();
      } catch (err) {
        outEl.innerHTML = `<div class="mk-panel"><div class="mk-empty">Error: ${esc(err.message)}</div></div>`;
        return;
      }
    }
    paintChart();
  }

  function chartCharTitle(ch) {
    const m = CHART.charMap?.get(ch);
    const tuple = CHART.bundle?.rhymes.chars[ch];
    const fq = tuple && (tuple[3] || tuple[4]) ? `反切 ${tuple[3] || '?'}${tuple[4] || '?'}` : '';
    const rd = m ? (CHART.reading === 'gx' ? m.gx || m.ghc : m.ghc || m.gx) : '';
    const gl = m ? m.cn || m.en || '' : '';
    return [ch, rd ? `[${rd}]` : '', fq, gl].filter(Boolean).join(' · ');
  }

  function paintChart() {
    const outEl = CHART.container;
    const b = CHART.bundle;
    if (!outEl || !b) return;

    let bodyHtml = '';
    let extraControls = '';

    if (CHART.mode === 'rhyme') {
      const onsetCounts = new Map();
      const byRhyme = new Map();
      const finalCounts = new Map();

      for (const [ch, tuple] of Object.entries(b.rhymes.chars)) {
        const [rhyme, tone, group] = tuple;
        const m = CHART.charMap?.get(ch);
        const rd = (m ? (CHART.reading === 'gx' ? m.gx : m.ghc) : '')?.trim() || '';
        const head = initialOf(rd);
        if (group && head) {
          let r = onsetCounts.get(group);
          if (!r) { r = new Map(); onsetCounts.set(group, r); }
          r.set(head, (r.get(head) || 0) + 1);
        }
        if (typeof rhyme !== 'number') continue;
        const key = `${rhyme}·${tone ?? 0}`;
        let row = byRhyme.get(key);
        if (!row) { row = new Map(); byRhyme.set(key, row); }
        let col = row.get(group || '');
        if (!col) { col = []; row.set(group || '', col); }
        col.push(ch);
        const fin = rd && head ? toneOff(rd).slice(head.length) : '';
        if (fin) {
          let fc = finalCounts.get(key);
          if (!fc) { fc = new Map(); finalCounts.set(key, fc); }
          fc.set(fin, (fc.get(fin) || 0) + 1);
        }
      }

      const onsetsByClass = new Map();
      for (const [g, row] of onsetCounts) {
        onsetsByClass.set(g, [...row.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([h]) => h));
      }
      const finalsByKey = new Map();
      for (const [k, row] of finalCounts) {
        finalsByKey.set(k, [...row.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([f]) => f));
      }

      const rows = [...byRhyme.entries()].map(([key, cols]) => {
        const [rhyme, tone] = key.split('·').map(Number);
        let count = 0;
        for (const col of cols.values()) {
          col.sort((a, b) => (a.codePointAt(0) || 0) - (b.codePointAt(0) || 0));
          count += col.length;
        }
        return { key, rhyme, tone, cols, count };
      });
      rows.sort(
        CHART.adjacent
          ? (a, b) => a.rhyme - b.rhyme || TONES.indexOf(a.tone) - TONES.indexOf(b.tone)
          : (a, b) => TONES.indexOf(a.tone) - TONES.indexOf(b.tone) || a.rhyme - b.rhyme,
      );

      const q = CHART.filter.trim();
      const qTangut = [...q].filter((c) => (c.codePointAt(0) || 0) >= 0x17000);
      const filtered = rows.filter((row) => {
        if (CHART.toneFilter !== 'all' && String(row.tone) !== CHART.toneFilter) return false;
        if (!q) return true;
        if (qTangut.length) {
          for (const col of row.cols.values()) if (col.includes(qTangut[0])) return true;
          return false;
        }
        if (/^\d+$/.test(q)) return String(row.rhyme) === q || String(row.rhyme).startsWith(q);
        const fins = finalsByKey.get(row.key) || [];
        const gf = b.gong[String(row.rhyme)] || '';
        return fins.some((f) => f.toLowerCase().includes(q.toLowerCase())) || gf.toLowerCase().includes(q.toLowerCase());
      });

      extraControls = `
        <input id="mk-chart-filter" class="glass-input txg" style="flex:1 1 170px;min-width:160px;max-width:240px;padding:5px 9px;font-size:12px;" type="search" value="${esc(CHART.filter)}" placeholder="${esc(t('篩選韻號(11)、西夏字或韻母…', 'Rhyme #, char, or final…'))}" oninput="window.VyutpattiMkpoli.setChartFilter(this.value)" />
        <select class="glass-select" style="padding:5px 8px;font-size:11.5px;" onchange="window.VyutpattiMkpoli.setChartTone(this.value)">
          <option value="all" ${CHART.toneFilter === 'all' ? 'selected' : ''}>${esc(t('全部聲調', 'All Tones'))}</option>
          <option value="1" ${CHART.toneFilter === '1' ? 'selected' : ''}>${esc(t('平聲 (1)', 'Level (1)'))}</option>
          <option value="2" ${CHART.toneFilter === '2' ? 'selected' : ''}>${esc(t('上聲 (2)', 'Rising (2)'))}</option>
          <option value="4" ${CHART.toneFilter === '4' ? 'selected' : ''}>${esc(t('入聲 (4)', 'Entering (4)'))}</option>
        </select>
        <button type="button" class="mini-act ${CHART.adjacent ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.toggleChartAdj()">${esc(CHART.adjacent ? t('排序：平上相鄰', 'Paired Tones') : t('排序：依聲調分卷', 'By Tone'))}</button>
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:var(--text-secondary);cursor:pointer;"><input type="checkbox" ${CHART.showTibetan ? 'checked' : ''} onchange="window.VyutpattiMkpoli.setChartTib(this.checked)"> ${esc(t('藏文對音', 'Tibetan'))}</label>
        <select class="glass-select" style="padding:5px 8px;font-size:11.5px;" onchange="window.VyutpattiMkpoli.setChartReading(this.value)">
          <option value="gx" ${CHART.reading === 'gx' ? 'selected' : ''}>GX2024.11 (龔勳)</option>
          <option value="ghc" ${CHART.reading === 'ghc' ? 'selected' : ''}>GHC (龔煌城)</option>
        </select>`;

      const thead = `<thead><tr><th class="mk-corner">${esc(t('韻部／韻母', 'Rhyme / Final'))}</th>${TONGYIN_CLASSES.map((cls) => {
        const ons = onsetsByClass.get(cls.roman) || [];
        return `<th class="mk-grp-th"><div class="mk-mono" style="color:var(--accent);">${cls.roman}</div><div class="txg" style="font-size:13px;white-space:nowrap;">${cls.tangut}</div><div style="font-size:10.5px;font-weight:400;color:var(--text-secondary);">${esc(isEn() ? cls.en : cls.zh)}</div>${ons.length ? `<div class="mk-mono" style="font-size:9.5px;color:var(--text-muted);">${esc(ons.join(' '))}</div>` : ''}</th>`;
      }).join('')}</tr></thead>`;

      const tbodyRows = filtered
        .map((row, idx) => {
          let html = '';
          if (!CHART.adjacent && (idx === 0 || filtered[idx - 1].tone !== row.tone)) {
            html += `<tr class="mk-tone-div"><th colspan="${GROUPS.length + 1}">${esc(toneLabel(row.tone))}</th></tr>`;
          }
          const cnList = b.chinese[String(row.rhyme)];
          const isOpen = CHART.openedChineseKey === row.key;
          const fins = finalsByKey.get(row.key) || (b.gong[String(row.rhyme)] ? [b.gong[String(row.rhyme)]] : []);
          const tibRow = b.tibetan[row.key];

          html += `<tr><th class="mk-rhyme-th">${
            cnList?.length
              ? `<button type="button" class="mk-rhyme-btn ${isOpen ? 'is-open' : ''}" title="${esc(t('點擊展開漢字對音', 'Toggle Chinese transcriptions'))}" onclick="window.VyutpattiMkpoli.toggleChinese('${esc(row.key)}')">${row.rhyme}</button>`
              : `<span class="mk-mono" style="font-weight:600;">${row.rhyme}</span>`
          }${CHART.adjacent ? `<div class="mk-sub-tone">${esc(toneLabel(row.tone))}</div>` : ''}${fins.length ? `<div class="mk-sub-fin ipa">${esc(fins.join(' '))}</div>` : ''}<div class="mk-sub-cnt">${row.count}</div></th>${GROUPS.map((g) => {
            const chars = row.cols.get(g) || [];
            const tib = CHART.showTibetan && tibRow?.[g] ? tibRow[g] : [];
            return `<td>${chars.map((ch) => `<button type="button" class="mk-cell txg" title="${esc(chartCharTitle(ch))}" onclick="window.VyutpattiWeb.lookup('${esc(ch)}')">${esc(ch)}</button>`).join('')}${
              tib.length ? `<div class="mk-tib">${tib.map(([s, w]) => `<span title="${esc(w)}">${esc(s)}</span>`).join(' ')}</div>` : ''
            }</td>`;
          }).join('')}</tr>`;

          if (isOpen && cnList) {
            html += `<tr class="mk-cn-row"><td colspan="${GROUPS.length + 1}"><span style="color:var(--accent);margin-right:8px;font-size:11px;">${esc(t(`第 ${row.rhyme} 韻漢字對音：`, `Rhyme ${row.rhyme} Chinese transcriptions:`))}</span>${cnList
              .map(([h, f]) => `<span style="margin-right:8px;">${esc(h)}${f ? `<small class="mk-mono" style="color:var(--text-muted);margin-left:2px;">${esc(f)}</small>` : ''}</span>`)
              .join('')}</td></tr>`;
          }
          return html;
        })
        .join('');

      bodyHtml = `<div class="mk-chart-wrap"><table class="mk-chart-table">${thead}<tbody>${tbodyRows}</tbody></table></div>`;
    } else {
      // Fanqie Upper × Lower Grid
      const grid = new Map();
      const upperUses = new Map();
      const lowerUses = new Map();
      for (const [ch, tuple] of Object.entries(b.rhymes.chars)) {
        const u = tuple[3] || tuple[5];
        const l = tuple[4] || tuple[6];
        if (!u || !l || u === '?' || l === '?') continue;
        let row = grid.get(l);
        if (!row) { row = new Map(); grid.set(l, row); }
        let cell = row.get(u);
        if (!cell) { cell = []; row.set(u, cell); }
        cell.push(ch);
        upperUses.set(u, (upperUses.get(u) || 0) + 1);
        lowerUses.set(l, (lowerUses.get(l) || 0) + 1);
      }
      const allUppers = [...upperUses.entries()].sort((a, b) => b[1] - a[1] || (a[0].codePointAt(0) || 0) - (b[0].codePointAt(0) || 0)).map(([c]) => c);
      const allLowers = [...lowerUses.entries()].sort((a, b) => b[1] - a[1] || (a[0].codePointAt(0) || 0) - (b[0].codePointAt(0) || 0)).map(([c]) => c);

      const qChars = [...CHART.spellingSearch.trim()].filter((c) => (c.codePointAt(0) || 0) >= 0x17000);
      let pageUppers, visLowers, pageCount = Math.max(1, Math.ceil(allUppers.length / PER_PAGE));
      if (qChars.length) {
        const target = qChars[0];
        const cu = new Set(), cl = new Set();
        for (const [l, row] of grid) {
          for (const [u, chars] of row) {
            if (chars.includes(target) || u === target || l === target) { cu.add(u); cl.add(l); }
          }
        }
        pageUppers = [...cu].slice(0, PER_PAGE);
        visLowers = [...cl];
        pageCount = 1;
      } else {
        const safe = Math.min(CHART.spellingPage, pageCount - 1);
        pageUppers = allUppers.slice(safe * PER_PAGE, (safe + 1) * PER_PAGE);
        visLowers = allLowers.filter((l) => {
          const row = grid.get(l);
          return row && pageUppers.some((u) => (row.get(u)?.length || 0) > 0);
        });
      }

      extraControls = `
        <input id="mk-spell-q" class="glass-input txg" style="min-width:170px;max-width:240px;padding:5px 9px;font-size:12px;" type="search" value="${esc(CHART.spellingSearch)}" placeholder="${esc(t('輸入西夏字定位上／下字…', 'Locate Tangut glyph / speller…'))}" oninput="window.VyutpattiMkpoli.setSpellSearch(this.value)" />
        ${!CHART.spellingSearch.trim() ? `<div style="margin-left:auto;display:inline-flex;align-items:center;gap:6px;font-size:11.5px;">
          <button type="button" class="mini-act" ${CHART.spellingPage <= 0 ? 'disabled' : ''} onclick="window.VyutpattiMkpoli.stepSpellPage(-1)">◀</button>
          <span class="mk-mono">${esc(t(`上字第 ${CHART.spellingPage + 1} / ${pageCount} 頁`, `Page ${CHART.spellingPage + 1} / ${pageCount}`))}</span>
          <button type="button" class="mini-act" ${CHART.spellingPage + 1 >= pageCount ? 'disabled' : ''} onclick="window.VyutpattiMkpoli.stepSpellPage(1)">▶</button>
        </div>` : ''}`;

      const thead = `<thead><tr><th class="mk-corner">${esc(t('下字 ╲ 上字', 'Lower \\ Upper'))}</th>${pageUppers
        .map((u) => {
          const m = CHART.charMap?.get(u);
          const rd = m ? (CHART.reading === 'gx' ? m.gx || m.ghc : m.ghc || m.gx) : '';
          return `<th class="mk-grp-th"><button type="button" class="mk-cell txg" title="${esc(chartCharTitle(u))}" onclick="window.VyutpattiWeb.lookup('${esc(u)}')">${esc(u)}</button>${rd ? `<div class="mk-sub-fin ipa">${esc(rd)}</div>` : ''}</th>`;
        })
        .join('')}</tr></thead>`;

      const tbody = visLowers
        .map((l) => {
          const row = grid.get(l);
          const m = CHART.charMap?.get(l);
          const rd = m ? (CHART.reading === 'gx' ? m.gx || m.ghc : m.ghc || m.gx) : '';
          return `<tr><th class="mk-rhyme-th"><button type="button" class="mk-cell txg" title="${esc(chartCharTitle(l))}" onclick="window.VyutpattiWeb.lookup('${esc(l)}')">${esc(l)}</button>${rd ? `<div class="mk-sub-fin ipa">${esc(rd)}</div>` : ''}</th>${pageUppers
            .map((u) => `<td>${(row?.get(u) || []).map((ch) => `<button type="button" class="mk-cell txg" title="${esc(chartCharTitle(ch))}" onclick="window.VyutpattiWeb.lookup('${esc(ch)}')">${esc(ch)}</button>`).join('')}</td>`)
            .join('')}</tr>`;
        })
        .join('');

      bodyHtml = `<div class="mk-chart-wrap"><table class="mk-chart-table">${thead}<tbody>${tbody}</tbody></table></div>`;
    }

    outEl.innerHTML = `
      <div class="mk-panel">
        <div class="mk-toolbar">
          <div class="apple-seg">
            <button type="button" class="${CHART.mode === 'rhyme' ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.setChartMode('rhyme')">${esc(t('韻類 × 九聲類韻圖', 'Rhyme × 9 Classes'))}</button>
            <button type="button" class="${CHART.mode === 'spelling' ? 'is-active' : ''}" onclick="window.VyutpattiMkpoli.setChartMode('spelling')">${esc(t('反切上字 × 下字矩陣', 'Fanqie Upper × Lower'))}</button>
          </div>
          ${extraControls}
        </div>
        ${bodyHtml}
        <div class="mk-foot">
          <span>${esc(t('九聲類據《同音》分部（孫伯君 2017），韻類、反切與藏漢對音資料整合自 mkpoli/tangut-input（MIT；參龔煌城、李範文、郭抒遠）。點擊韻號可展開漢字對音，點擊字形即查辭書。', '9 initial classes from Tongyin; rhymes, fanqie & Tibetan/Chinese transcriptions from mkpoli/tangut-input (MIT). Click rhyme numbers for Chinese transcriptions; click any glyph to lookup.'))}</span>
          <a href="https://tangut.mkpo.li/chart" target="_blank" rel="noopener">tangut.mkpo.li/chart ↗</a>
        </div>
      </div>`;
  }

  window.VyutpattiMkpoli = {
    renderDraw,
    renderChains,
    renderChart,
    openChainChar: function (ch) {
      CHAINS.query = ch;
      CHAINS.onlyCross = false;
      CHAINS.openId = null;
      if (CHAINS.index) paintChains();
    },
    drawUndo: function () {
      if (!DRAW.strokes.length) return;
      DRAW.redo.push(DRAW.strokes.pop());
      paintDrawCanvas();
      updateDrawResults();
    },
    drawRedo: function () {
      if (!DRAW.redo.length) return;
      DRAW.strokes.push(DRAW.redo.pop());
      paintDrawCanvas();
      updateDrawResults();
    },
    drawClear: function () {
      if (DRAW.strokes.length) DRAW.clearedBackup = DRAW.strokes.slice();
      DRAW.current = null;
      DRAW.strokes = [];
      DRAW.redo = [];
      DRAW.strokeFilter = 'all';
      paintDrawCanvas();
      updateDrawResults();
    },
    drawRestore: function () {
      if (!DRAW.clearedBackup || !DRAW.clearedBackup.length) return;
      DRAW.strokes = DRAW.clearedBackup.slice();
      DRAW.clearedBackup = null;
      DRAW.redo = [];
      paintDrawCanvas();
      updateDrawResults();
    },
    drawCycleGuide: function () {
      DRAW.guide = DRAW.guide === 'nine' ? 'cross' : DRAW.guide === 'cross' ? 'none' : 'nine';
      const btn = document.getElementById('mk-draw-guide-btn');
      if (btn) btn.textContent = DRAW.guide === 'nine' ? t('九宮格', '9-Grid') : DRAW.guide === 'cross' ? t('田字格', 'Cross') : t('無格', 'Blank');
      paintDrawCanvas();
    },
    drawSetPartial: function (val) {
      DRAW.partial = Boolean(val);
      const b1 = document.getElementById('mk-mode-full');
      const b2 = document.getElementById('mk-mode-part');
      if (b1) b1.classList.toggle('is-active', !DRAW.partial);
      if (b2) b2.classList.toggle('is-active', DRAW.partial);
      updateDrawResults();
    },
    drawSetFilter: function (f) {
      DRAW.strokeFilter = f;
      updateDrawResults();
    },
    drawInspect: function (ch) {
      DRAW.inspectedChar = ch;
      paintDrawInspector();
    },
    drawToggleOverlay: function () {
      DRAW.showOverlay = !DRAW.showOverlay;
      paintDrawInspector();
    },
    drawPick: function (ch) {
      pushHwHist(ch);
      if (DRAW.compoundMode) {
        DRAW.buffer += ch;
        syncCompoundUi();
        window.VyutpattiMkpoli.drawClear();
      } else {
        window.VyutpattiWeb.lookup(ch);
      }
    },
    drawLookupBuffer: function () {
      if (DRAW.buffer) window.VyutpattiWeb.lookup(DRAW.buffer);
    },
    drawCopyBuffer: function (btn) {
      if (DRAW.buffer && window.VyutpattiWeb) window.VyutpattiWeb.copy(DRAW.buffer, btn);
    },
    drawBackspace: function () {
      DRAW.buffer = [...DRAW.buffer].slice(0, -1).join('');
      syncCompoundUi();
    },
    drawClearBuffer: function () {
      DRAW.buffer = '';
      syncCompoundUi();
    },
    drawLoadTrace: function (input) {
      const f = input && input.files && input.files[0];
      if (f) applyDrawTraceFile(f);
      if (input) input.value = '';
    },
    drawSetTraceOpacity: function (val) {
      DRAW.traceOpacity = Math.max(0.1, Math.min(0.9, Number(val) / 100));
      syncTraceUi();
    },
    drawClearTrace: function () {
      if (DRAW.traceUrl) URL.revokeObjectURL(DRAW.traceUrl);
      DRAW.traceUrl = null;
      syncTraceUi();
    },
    drawOpt: function (key, val) {
      DRAW[key] = Boolean(val);
      if (key === 'compoundMode') syncCompoundUi();
      updateDrawResults();
    },
    setChainGraph: function (g) { CHAINS.graph = g; CHAINS.openId = null; paintChains(); },
    setChainQuery: function (v) {
      CHAINS.query = v;
      CHAINS.openId = null;
      paintChains();
      const inp = document.getElementById('mk-chains-q');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    },
    toggleChainCross: function () { CHAINS.onlyCross = !CHAINS.onlyCross; paintChains(); },
    setChainReading: function (r) { CHAINS.reading = r; paintChains(); },
    toggleChain: function (id) { CHAINS.openId = CHAINS.openId === id ? null : id; paintChains(); },
    jumpChain: function (id) {
      const c = CHAINS.index?.chains.get(id);
      if (!c) return;
      CHAINS.graph = c.graph;
      CHAINS.onlyCross = false;
      CHAINS.query = id;
      CHAINS.openId = id;
      paintChains();
    },
    expandLinks: function (id) { CHAINS.expandedLinks.add(id); paintChains(); },
    setChartMode: function (m) { CHART.mode = m; paintChart(); },
    setChartFilter: function (v) {
      CHART.filter = v;
      paintChart();
      const inp = document.getElementById('mk-chart-filter');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    },
    setChartTone: function (v) { CHART.toneFilter = v; paintChart(); },
    toggleChartAdj: function () { CHART.adjacent = !CHART.adjacent; paintChart(); },
    setChartTib: function (v) { CHART.showTibetan = Boolean(v); paintChart(); },
    setChartReading: function (r) { CHART.reading = r; paintChart(); },
    toggleChinese: function (key) { CHART.openedChineseKey = CHART.openedChineseKey === key ? null : key; paintChart(); },
    setSpellSearch: function (v) {
      CHART.spellingSearch = v;
      paintChart();
      const inp = document.getElementById('mk-spell-q');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    },
    stepSpellPage: function (d) { CHART.spellingPage = Math.max(0, CHART.spellingPage + d); paintChart(); },
  };
})();
