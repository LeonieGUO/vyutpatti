/**
 * Browser & Node.js standalone entry point for `docs/tangut-synth.js`.
 * Built automatically from `shared/tangutSynthCore.ts` by `scripts/build_shared_docs_bundles.mjs`.
 * Preserves the exact `window.VyutpattiSynth` and CommonJS `module.exports` API.
 */
import {
  TARGET_SR,
  assignProsodicTones,
  buildTangutPlan,
  loadPrefs,
  parseGHC,
  parseGX202411,
  parseKycSof,
  parseMiyake2019,
  parseNishida1966,
  parsePoly2026,
  parseReading,
  parseScholarReading,
  renderGesturesToPCM,
  resolveTextToFeet,
  savePrefs,
  type CharPron,
  type ChimeraExports,
  type TangutPhonSystem,
  type TangutScholarSystem,
  type TangutSynthPrefs,
  type TangutVoiceGender,
} from './tangutSynthCore';

interface GlobalWithSynth {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
  VyutpattiSynth?: VyutpattiSynthApi;
}

interface CachedAudio {
  buffer: AudioBuffer;
  ipa: string;
}

interface SpeakOptions {
  system?: TangutPhonSystem;
  voice?: TangutVoiceGender;
  rate?: number;
  button?: HTMLElement | null;
  lookupChar?: (ch: string) => CharPron | null | undefined;
  wasmUrl?: string;
  gapMs?: number;
  getCardEl?: (scholar: TangutScholarSystem) => HTMLElement | null;
}

interface VyutpattiSynthApi {
  wasmUrl: string;
  _defaultLookup: ((ch: string) => CharPron | null | undefined) | null;
  setDefaultLookup: (fn: ((ch: string) => CharPron | null | undefined) | null) => void;
  getPrefs: () => TangutSynthPrefs;
  setPrefs: (patch: Partial<TangutSynthPrefs>) => TangutSynthPrefs;
  subscribe: (fn: (state: Record<string, unknown>) => void) => () => void;
  speak: (input: string | { text?: string; reading?: string }, opts?: SpeakOptions) => Promise<Record<string, unknown>>;
  speakScholar: (
    input: { char?: string; reading?: string; scholar?: TangutScholarSystem; scholarLabel?: string },
    opts?: SpeakOptions,
  ) => Promise<Record<string, unknown>>;
  speakCompareSequence: (
    input: { char?: string; items?: Array<{ scholar: TangutScholarSystem; reading: string; label?: string }> },
    opts?: SpeakOptions,
  ) => Promise<Record<string, unknown>>;
  makeScholarKey: (char: string, scholar: TangutScholarSystem, rawReading: string) => string;
  stop: () => void;
  parseGX202411: typeof parseGX202411;
  parseGHC: typeof parseGHC;
  parsePoly2026: typeof parsePoly2026;
  parseMiyake2019: typeof parseMiyake2019;
  parseKycSof: typeof parseKycSof;
  parseNishida1966: typeof parseNishida1966;
  parseScholarReading: typeof parseScholarReading;
  parseReading: typeof parseReading;
  resolveTextToFeet: typeof resolveTextToFeet;
  assignProsodicTones: typeof assignProsodicTones;
  ensureWasm: (wasmUrlOrBytes?: string | ArrayBuffer | Uint8Array) => Promise<ChimeraExports>;
  buildTangutPlan: typeof buildTangutPlan;
  renderGesturesToPCM: typeof renderGesturesToPCM;
}

const root = (typeof globalThis !== 'undefined' ? globalThis : window) as unknown as GlobalWithSynth;

let wasmExports: ChimeraExports | null = null;
let wasmPromise: Promise<ChimeraExports> | null = null;

async function ensureWasm(wasmUrlOrBytes?: string | ArrayBuffer | Uint8Array): Promise<ChimeraExports> {
  if (wasmExports) return wasmExports;
  if (wasmPromise) return wasmPromise;
  wasmPromise = (async () => {
    let bytes: ArrayBuffer | Uint8Array;
    if (wasmUrlOrBytes instanceof ArrayBuffer || ArrayBuffer.isView(wasmUrlOrBytes)) {
      bytes = wasmUrlOrBytes;
    } else {
      const url = wasmUrlOrBytes || 'wasm/chimera.wasm';
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
      bytes = await res.arrayBuffer();
    }
    const { instance } = await WebAssembly.instantiate(bytes as BufferSource, {});
    wasmExports = instance.exports as unknown as ChimeraExports;
    return wasmExports;
  })();
  wasmPromise.catch(() => {
    wasmPromise = null;
  });
  return wasmPromise;
}

let prefs: TangutSynthPrefs = loadPrefs();
let audioCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activeKey: string | null = null;
let activeBtn: HTMLElement | null = null;
let activeCompareKey: string | null = null;
let activeCompareBtn: HTMLElement | null = null;
let playSeq = 0;
const bufferCache = new Map<string, CachedAudio>();
const MAX_CACHE = 64;
const listeners = new Set<(state: Record<string, unknown>) => void>();

function emitState(state: Record<string, unknown>) {
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      /* ignore */
    }
  }
}

function getAudioContext(): AudioContext {
  if (!audioCtx) {
    const Ctx = root.AudioContext || root.webkitAudioContext;
    if (!Ctx) throw new Error('Web Audio API is not supported in this browser.');
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function clearActiveBtn() {
  if (activeBtn) {
    activeBtn.classList.remove('is-speaking', 'is-loading');
    activeBtn = null;
  }
}

function clearCompareBtn() {
  if (activeCompareBtn) {
    activeCompareBtn.classList.remove('is-speaking', 'is-loading');
    activeCompareBtn = null;
  }
  activeCompareKey = null;
}

function stop() {
  playSeq++;
  if (activeSource) {
    try {
      activeSource.stop();
    } catch {
      /* ignore */
    }
    try {
      activeSource.disconnect();
    } catch {
      /* ignore */
    }
    activeSource = null;
  }
  activeKey = null;
  clearActiveBtn();
  clearCompareBtn();
  emitState({ status: 'idle', key: null, compareKey: null, ipa: '', text: '', scholar: null, scholarLabel: '' });
}

function makeScholarKey(char: string, scholar: TangutScholarSystem, rawReading: string): string {
  return `scholar|${scholar}|${prefs.voice}|${prefs.rate}|${char || ''}|${rawReading || ''}`;
}

async function renderScholarCached(
  char: string,
  rawReading: string,
  scholar: TangutScholarSystem,
  voice: TangutVoiceGender,
  rate: number,
  ctx: AudioContext,
  wasmUrl?: string,
): Promise<{ key: string; cached: CachedAudio }> {
  const key = `scholar|${scholar}|${voice}|${rate}|${char || ''}|${rawReading || ''}`;
  let cached = bufferCache.get(key);
  if (cached) return { key, cached };
  const parsed = parseScholarReading(rawReading, scholar, true);
  if (!parsed) {
    throw new Error('無法解析此學者擬音 / Cannot parse reconstruction: ' + rawReading);
  }
  parsed.char = char || '';
  const e = await ensureWasm(wasmUrl || (root.VyutpattiSynth && root.VyutpattiSynth.wasmUrl));
  const plan = buildTangutPlan(e, [[parsed]], { voice, rate });
  const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
  const { pcm, sampleRate } = await renderGesturesToPCM(e, plan, sr, true);
  const audioBuf = ctx.createBuffer(1, pcm.length, sampleRate);
  audioBuf.getChannelData(0).set(pcm);
  cached = { buffer: audioBuf, ipa: plan.ipa };
  if (bufferCache.size >= MAX_CACHE) {
    const oldest = bufferCache.keys().next().value;
    if (oldest !== undefined) bufferCache.delete(oldest);
  }
  bufferCache.set(key, cached);
  return { key, cached };
}

async function speakScholar(
  input: { char?: string; reading?: string; scholar?: TangutScholarSystem; scholarLabel?: string },
  opts?: SpeakOptions,
): Promise<Record<string, unknown>> {
  const options = opts || {};
  const char = (input && input.char) || '';
  const reading = (input && input.reading) || '';
  const scholar: TangutScholarSystem = (input && input.scholar) || 'gx202411';
  const scholarLabel = (input && input.scholarLabel) || scholar;
  const voice = options.voice || prefs.voice;
  const rate = options.rate || prefs.rate;
  const btn = options.button || null;
  const key = `scholar|${scholar}|${voice}|${rate}|${char}|${reading}`;

  if (activeKey === key && !activeCompareKey && (activeSource || (btn && btn.classList.contains('is-loading')))) {
    stop();
    return { stopped: true };
  }

  stop();
  const mySeq = ++playSeq;
  activeKey = key;
  activeBtn = btn;
  if (btn) btn.classList.add('is-loading');

  const ctx = getAudioContext();
  emitState({ status: 'loading', key, compareKey: null, text: char || reading, ipa: '', system: scholar, scholar, scholarLabel, voice });

  try {
    const { cached } = await renderScholarCached(char, reading, scholar, voice, rate, ctx, options.wasmUrl);
    if (mySeq !== playSeq) return { cancelled: true };

    if (btn) {
      btn.classList.remove('is-loading');
      btn.classList.add('is-speaking');
    }

    const src = ctx.createBufferSource();
    src.buffer = cached.buffer;
    src.connect(ctx.destination);
    activeSource = src;
    emitState({ status: 'playing', key, compareKey: null, text: char || reading, ipa: cached.ipa, system: scholar, scholar, scholarLabel, voice });

    src.onended = () => {
      if (activeSource === src) {
        activeSource = null;
        activeKey = null;
        clearActiveBtn();
        emitState({ status: 'idle', key: null, compareKey: null, ipa: '', text: '', scholar: null, scholarLabel: '' });
      }
    };
    src.start();
    return { playing: true, ipa: cached.ipa, duration: cached.buffer.duration };
  } catch (err) {
    if (mySeq === playSeq) {
      activeKey = null;
      clearActiveBtn();
      emitState({
        status: 'error',
        key: null,
        compareKey: null,
        text: char || reading,
        scholar,
        scholarLabel,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    throw err;
  }
}

async function speakCompareSequence(
  input: { char?: string; items?: Array<{ scholar: TangutScholarSystem; reading: string; label?: string }> },
  opts?: SpeakOptions,
): Promise<Record<string, unknown>> {
  const options = opts || {};
  const char = (input && input.char) || '';
  const items = (input && Array.isArray(input.items) ? input.items : []).filter((x) => x && x.reading);
  if (!items.length) return { empty: true };
  const voice = options.voice || prefs.voice;
  const rate = options.rate || prefs.rate;
  const btn = options.button || null;
  const cKey = `compare|${char}`;

  if (activeCompareKey === cKey) {
    stop();
    return { stopped: true };
  }

  stop();
  const mySeq = ++playSeq;
  activeCompareKey = cKey;
  activeCompareBtn = btn;
  if (btn) btn.classList.add('is-loading');

  const ctx = getAudioContext();
  const gapMs = options.gapMs != null ? Number(options.gapMs) : 340;

  try {
    for (let i = 0; i < items.length; i++) {
      if (mySeq !== playSeq) return { cancelled: true };
      const it = items[i];
      const sKey = `scholar|${it.scholar}|${voice}|${rate}|${char}|${it.reading}`;
      activeKey = sKey;
      const cardEl = typeof options.getCardEl === 'function' ? options.getCardEl(it.scholar) : null;
      clearActiveBtn();
      if (cardEl) {
        activeBtn = cardEl;
        cardEl.classList.add('is-loading');
      }
      emitState({
        status: 'loading',
        key: sKey,
        compareKey: cKey,
        text: char || it.reading,
        ipa: '',
        system: it.scholar,
        scholar: it.scholar,
        scholarLabel: it.label || it.scholar,
        compareIndex: i,
        compareTotal: items.length,
        voice,
      });

      let rendered;
      try {
        rendered = await renderScholarCached(char, it.reading, it.scholar, voice, rate, ctx, options.wasmUrl);
      } catch {
        continue;
      }
      if (mySeq !== playSeq) return { cancelled: true };

      if (btn) {
        btn.classList.remove('is-loading');
        btn.classList.add('is-speaking');
      }
      if (cardEl) {
        cardEl.classList.remove('is-loading');
        cardEl.classList.add('is-speaking');
      }

      await new Promise<void>((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = rendered.cached.buffer;
        src.connect(ctx.destination);
        activeSource = src;
        emitState({
          status: 'playing',
          key: sKey,
          compareKey: cKey,
          text: char || it.reading,
          ipa: rendered.cached.ipa,
          system: it.scholar,
          scholar: it.scholar,
          scholarLabel: it.label || it.scholar,
          compareIndex: i,
          compareTotal: items.length,
          voice,
        });
        src.onended = () => {
          if (activeSource === src) activeSource = null;
          resolve();
        };
        src.start();
      });

      if (mySeq !== playSeq) return { cancelled: true };
      if (i < items.length - 1 && gapMs > 0) {
        await new Promise((r) => setTimeout(r, gapMs));
      }
    }

    if (mySeq === playSeq) {
      activeKey = null;
      clearActiveBtn();
      clearCompareBtn();
      emitState({ status: 'idle', key: null, compareKey: null, ipa: '', text: '', scholar: null, scholarLabel: '' });
    }
    return { completed: true };
  } catch (err) {
    if (mySeq === playSeq) {
      activeKey = null;
      clearActiveBtn();
      clearCompareBtn();
      emitState({
        status: 'error',
        key: null,
        compareKey: null,
        text: char,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    throw err;
  }
}

async function speak(
  input: string | { text?: string; reading?: string },
  opts?: SpeakOptions,
): Promise<Record<string, unknown>> {
  const options = opts || {};
  const text = typeof input === 'string' ? input : (input && input.text) || '';
  const reading = typeof input === 'object' && input && input.reading ? input.reading : '';
  const system = options.system || prefs.system;
  const voice = options.voice || prefs.voice;
  const rate = options.rate || prefs.rate;
  const btn = options.button || null;
  const key = `${system}|${voice}|${rate}|${text}|${reading}`;

  if (activeKey === key && (activeSource || (btn && btn.classList.contains('is-loading')))) {
    stop();
    return { stopped: true };
  }

  stop();
  const mySeq = ++playSeq;
  activeKey = key;
  activeBtn = btn;
  if (btn) btn.classList.add('is-loading');

  const ctx = getAudioContext();
  emitState({ status: 'loading', key, text, ipa: '', system, voice });

  try {
    let cached = bufferCache.get(key);
    if (!cached) {
      const lookupChar = options.lookupChar || (root.VyutpattiSynth && root.VyutpattiSynth._defaultLookup);
      const feet = resolveTextToFeet({ text, reading }, lookupChar, system);
      if (!feet.length) {
        throw new Error('找不到對應的西夏文擬音資料 / No Tangut pronunciation found');
      }
      const e = await ensureWasm(options.wasmUrl || (root.VyutpattiSynth && root.VyutpattiSynth.wasmUrl));
      if (mySeq !== playSeq) return { cancelled: true };

      const plan = buildTangutPlan(e, feet, { voice, rate });
      const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
      const { pcm, sampleRate } = await renderGesturesToPCM(e, plan, sr, true);
      if (mySeq !== playSeq) return { cancelled: true };

      const audioBuf = ctx.createBuffer(1, pcm.length, sampleRate);
      audioBuf.getChannelData(0).set(pcm);

      cached = { buffer: audioBuf, ipa: plan.ipa };
      if (bufferCache.size >= MAX_CACHE) {
        const oldest = bufferCache.keys().next().value;
        if (oldest !== undefined) bufferCache.delete(oldest);
      }
      bufferCache.set(key, cached);
    }

    if (mySeq !== playSeq) return { cancelled: true };
    if (btn) {
      btn.classList.remove('is-loading');
      btn.classList.add('is-speaking');
    }

    const src = ctx.createBufferSource();
    src.buffer = cached.buffer;
    src.connect(ctx.destination);
    activeSource = src;
    emitState({ status: 'playing', key, text, ipa: cached.ipa, system, voice });

    src.onended = () => {
      if (activeSource === src) {
        activeSource = null;
        activeKey = null;
        clearActiveBtn();
        emitState({ status: 'idle', key: null, text: '', ipa: '' });
      }
    };
    src.start();
    return { playing: true, ipa: cached.ipa, duration: cached.buffer.duration };
  } catch (err) {
    if (mySeq === playSeq) {
      activeKey = null;
      clearActiveBtn();
      emitState({ status: 'error', key: null, text, error: err instanceof Error ? err.message : String(err) });
    }
    throw err;
  }
}

function getPrefs(): TangutSynthPrefs {
  return { ...prefs };
}

function setPrefs(patch: Partial<TangutSynthPrefs>): TangutSynthPrefs {
  prefs = {
    system: patch.system === 'ghc' ? 'ghc' : patch.system === 'gx202411' ? 'gx202411' : prefs.system,
    voice: patch.voice === 'female' ? 'female' : patch.voice === 'male' ? 'male' : prefs.voice,
    rate: patch.rate != null ? Number(patch.rate) : prefs.rate,
    engine: prefs.engine,
  };
  savePrefs(prefs);
  emitState({ status: activeSource ? 'playing' : 'idle', prefs: { ...prefs } });
  return { ...prefs };
}

function subscribe(fn: (state: Record<string, unknown>) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const api: VyutpattiSynthApi = {
  wasmUrl: 'wasm/chimera.wasm',
  _defaultLookup: null,
  setDefaultLookup(fn) {
    api._defaultLookup = fn;
  },
  getPrefs,
  setPrefs,
  subscribe,
  speak,
  speakScholar,
  speakCompareSequence,
  makeScholarKey,
  stop,
  parseGX202411,
  parseGHC,
  parsePoly2026,
  parseMiyake2019,
  parseKycSof,
  parseNishida1966,
  parseScholarReading,
  parseReading,
  resolveTextToFeet,
  assignProsodicTones,
  ensureWasm,
  buildTangutPlan,
  renderGesturesToPCM,
};

root.VyutpattiSynth = api;

export default api;
