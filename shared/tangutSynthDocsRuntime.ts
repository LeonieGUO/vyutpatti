import {
  TARGET_SR,
  buildTangutPlan,
  loadPrefs,
  parseScholarReading,
  renderGesturesToPCM,
  type CharPron,
  type ChimeraExports,
  type TangutPhonSystem,
  type TangutScholarSystem,
  type TangutSynthPrefs,
  type TangutVoiceGender,
} from './tangutSynthCore';

export interface CachedAudio {
  buffer: AudioBuffer;
  ipa: string;
}

export interface SpeakOptions {
  system?: TangutPhonSystem;
  voice?: TangutVoiceGender;
  rate?: number;
  button?: HTMLElement | null;
  lookupChar?: (ch: string) => CharPron | null | undefined;
  wasmUrl?: string;
  gapMs?: number;
  getCardEl?: (scholar: TangutScholarSystem) => HTMLElement | null;
}

export interface SynthRuntimeState {
  prefs: TangutSynthPrefs;
  audioCtx: AudioContext | null;
  activeSource: AudioBufferSourceNode | null;
  activeKey: string | null;
  activeBtn: HTMLElement | null;
  activeCompareKey: string | null;
  activeCompareBtn: HTMLElement | null;
  playSeq: number;
  bufferCache: Map<string, CachedAudio>;
  listeners: Set<(state: Record<string, unknown>) => void>;
  wasmExports: ChimeraExports | null;
  wasmPromise: Promise<ChimeraExports> | null;
}

interface GlobalAudioHost {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
  VyutpattiSynth?: { wasmUrl?: string; _defaultLookup?: ((ch: string) => CharPron | null | undefined) | null };
}

export const synthRoot = (typeof globalThis !== 'undefined' ? globalThis : window) as unknown as GlobalAudioHost;
export const MAX_CACHE = 64;

export const rt: SynthRuntimeState = {
  prefs: loadPrefs(),
  audioCtx: null,
  activeSource: null,
  activeKey: null,
  activeBtn: null,
  activeCompareKey: null,
  activeCompareBtn: null,
  playSeq: 0,
  bufferCache: new Map<string, CachedAudio>(),
  listeners: new Set(),
  wasmExports: null,
  wasmPromise: null,
};

export function emitState(state: Record<string, unknown>) {
  for (const fn of rt.listeners) {
    try {
      fn(state);
    } catch {
      /* ignore */
    }
  }
}

export async function ensureWasm(wasmUrlOrBytes?: string | ArrayBuffer | Uint8Array): Promise<ChimeraExports> {
  if (rt.wasmExports) return rt.wasmExports;
  if (rt.wasmPromise) return rt.wasmPromise;
  rt.wasmPromise = (async () => {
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
    rt.wasmExports = instance.exports as unknown as ChimeraExports;
    return rt.wasmExports;
  })();
  rt.wasmPromise.catch(() => {
    rt.wasmPromise = null;
  });
  return rt.wasmPromise;
}

export function getAudioContext(): AudioContext {
  if (!rt.audioCtx) {
    const Ctx = synthRoot.AudioContext || synthRoot.webkitAudioContext;
    if (!Ctx) throw new Error('Web Audio API is not supported in this browser.');
    rt.audioCtx = new Ctx();
  }
  if (rt.audioCtx.state === 'suspended') {
    rt.audioCtx.resume().catch(() => {});
  }
  return rt.audioCtx;
}

export function clearActiveBtn() {
  if (rt.activeBtn) {
    rt.activeBtn.classList.remove('is-speaking', 'is-loading');
    rt.activeBtn = null;
  }
}

export function clearCompareBtn() {
  if (rt.activeCompareBtn) {
    rt.activeCompareBtn.classList.remove('is-speaking', 'is-loading');
    rt.activeCompareBtn = null;
  }
  rt.activeCompareKey = null;
}

export function stopSynth() {
  rt.playSeq++;
  if (rt.activeSource) {
    try { rt.activeSource.stop(); } catch { /* ignore */ }
    try { rt.activeSource.disconnect(); } catch { /* ignore */ }
    rt.activeSource = null;
  }
  rt.activeKey = null;
  clearActiveBtn();
  clearCompareBtn();
  emitState({ status: 'idle', key: null, compareKey: null, ipa: '', text: '', scholar: null, scholarLabel: '' });
}

export async function renderScholarCached(
  char: string,
  rawReading: string,
  scholar: TangutScholarSystem,
  voice: TangutVoiceGender,
  rate: number,
  ctx: AudioContext,
  wasmUrl?: string,
): Promise<{ key: string; cached: CachedAudio }> {
  const key = `scholar|${scholar}|${voice}|${rate}|${char || ''}|${rawReading || ''}`;
  let cached = rt.bufferCache.get(key);
  if (cached) return { key, cached };
  const parsed = parseScholarReading(rawReading, scholar, true);
  if (!parsed) throw new Error('無法解析此學者擬音 / Cannot parse reconstruction: ' + rawReading);
  parsed.char = char || '';
  const e = await ensureWasm(wasmUrl || synthRoot.VyutpattiSynth?.wasmUrl);
  const plan = buildTangutPlan(e, [[parsed]], { voice, rate });
  const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
  const { pcm, sampleRate } = await renderGesturesToPCM(e, plan, sr, true);
  const audioBuf = ctx.createBuffer(1, pcm.length, sampleRate);
  audioBuf.getChannelData(0).set(pcm);
  cached = { buffer: audioBuf, ipa: plan.ipa };
  if (rt.bufferCache.size >= MAX_CACHE) {
    const oldest = rt.bufferCache.keys().next().value;
    if (oldest !== undefined) rt.bufferCache.delete(oldest);
  }
  rt.bufferCache.set(key, cached);
  return { key, cached };
}

export async function speakScholar(
  input: { char?: string; reading?: string; scholar?: TangutScholarSystem; scholarLabel?: string },
  opts?: SpeakOptions,
): Promise<Record<string, unknown>> {
  const options = opts || {};
  const char = input?.char || '';
  const reading = input?.reading || '';
  const scholar: TangutScholarSystem = input?.scholar || 'gx202411';
  const scholarLabel = input?.scholarLabel || scholar;
  const voice = options.voice || rt.prefs.voice;
  const rate = options.rate || rt.prefs.rate;
  const btn = options.button || null;
  const key = `scholar|${scholar}|${voice}|${rate}|${char}|${reading}`;

  if (rt.activeKey === key && !rt.activeCompareKey && (rt.activeSource || btn?.classList.contains('is-loading'))) {
    stopSynth();
    return { stopped: true };
  }
  stopSynth();
  const mySeq = ++rt.playSeq;
  rt.activeKey = key;
  rt.activeBtn = btn;
  if (btn) btn.classList.add('is-loading');

  const ctx = getAudioContext();
  emitState({ status: 'loading', key, compareKey: null, text: char || reading, ipa: '', system: scholar, scholar, scholarLabel, voice });

  try {
    const { cached } = await renderScholarCached(char, reading, scholar, voice, rate, ctx, options.wasmUrl);
    if (mySeq !== rt.playSeq) return { cancelled: true };
    if (btn) {
      btn.classList.remove('is-loading');
      btn.classList.add('is-speaking');
    }
    const src = ctx.createBufferSource();
    src.buffer = cached.buffer;
    src.connect(ctx.destination);
    rt.activeSource = src;
    emitState({ status: 'playing', key, compareKey: null, text: char || reading, ipa: cached.ipa, system: scholar, scholar, scholarLabel, voice });
    src.addEventListener('ended', () => {
      if (rt.activeSource === src) {
        rt.activeSource = null;
        rt.activeKey = null;
        clearActiveBtn();
        emitState({ status: 'idle', key: null, compareKey: null, ipa: '', text: '', scholar: null, scholarLabel: '' });
      }
    });
    src.start();
    return { playing: true, ipa: cached.ipa, duration: cached.buffer.duration };
  } catch (err) {
    if (mySeq === rt.playSeq) {
      rt.activeKey = null;
      clearActiveBtn();
      emitState({ status: 'error', key: null, compareKey: null, text: char || reading, scholar, scholarLabel, error: err instanceof Error ? err.message : String(err) });
    }
    throw err;
  }
}

export async function speakCompareSequence(
  input: { char?: string; items?: Array<{ scholar: TangutScholarSystem; reading: string; label?: string }> },
  opts?: SpeakOptions,
): Promise<Record<string, unknown>> {
  const options = opts || {};
  const char = input?.char || '';
  const items = (Array.isArray(input?.items) ? input.items : []).filter((x) => x && x.reading);
  if (!items.length) return { empty: true };
  const voice = options.voice || rt.prefs.voice;
  const rate = options.rate || rt.prefs.rate;
  const btn = options.button || null;
  const cKey = `compare|${char}`;
  if (rt.activeCompareKey === cKey) {
    stopSynth();
    return { stopped: true };
  }
  stopSynth();
  const mySeq = ++rt.playSeq;
  rt.activeCompareKey = cKey;
  rt.activeCompareBtn = btn;
  if (btn) btn.classList.add('is-loading');

  const ctx = getAudioContext();
  const gapMs = options.gapMs != null ? Number(options.gapMs) : 340;
  try {
    for (let i = 0; i < items.length; i++) {
      if (mySeq !== rt.playSeq) return { cancelled: true };
      const it = items[i];
      const sKey = `scholar|${it.scholar}|${voice}|${rate}|${char}|${it.reading}`;
      rt.activeKey = sKey;
      const cardEl = typeof options.getCardEl === 'function' ? options.getCardEl(it.scholar) : null;
      clearActiveBtn();
      if (cardEl) {
        rt.activeBtn = cardEl;
        cardEl.classList.add('is-loading');
      }
      emitState({ status: 'loading', key: sKey, compareKey: cKey, text: char || it.reading, ipa: '', system: it.scholar, scholar: it.scholar, scholarLabel: it.label || it.scholar, compareIndex: i, compareTotal: items.length, voice });
      let rendered;
      try {
        rendered = await renderScholarCached(char, it.reading, it.scholar, voice, rate, ctx, options.wasmUrl);
      } catch {
        continue;
      }
      if (mySeq !== rt.playSeq) return { cancelled: true };
      if (btn) { btn.classList.remove('is-loading'); btn.classList.add('is-speaking'); }
      if (cardEl) { cardEl.classList.remove('is-loading'); cardEl.classList.add('is-speaking'); }
      await new Promise<void>((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = rendered.cached.buffer;
        src.connect(ctx.destination);
        rt.activeSource = src;
        emitState({ status: 'playing', key: sKey, compareKey: cKey, text: char || it.reading, ipa: rendered.cached.ipa, system: it.scholar, scholar: it.scholar, scholarLabel: it.label || it.scholar, compareIndex: i, compareTotal: items.length, voice });
        src.addEventListener('ended', () => { if (rt.activeSource === src) rt.activeSource = null; resolve(); });
        src.start();
      });
      if (mySeq !== rt.playSeq) return { cancelled: true };
      if (i < items.length - 1 && gapMs > 0) await new Promise((r) => setTimeout(r, gapMs));
    }
    if (mySeq === rt.playSeq) {
      rt.activeKey = null;
      clearActiveBtn();
      clearCompareBtn();
      emitState({ status: 'idle', key: null, compareKey: null, ipa: '', text: '', scholar: null, scholarLabel: '' });
    }
    return { completed: true };
  } catch (err) {
    if (mySeq === rt.playSeq) {
      rt.activeKey = null;
      clearActiveBtn();
      clearCompareBtn();
      emitState({ status: 'error', key: null, compareKey: null, text: char, error: err instanceof Error ? err.message : String(err) });
    }
    throw err;
  }
}
