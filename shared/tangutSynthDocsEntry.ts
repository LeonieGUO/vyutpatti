/**
 * Browser & Node.js standalone entry point for `docs/tangut-synth.js`.
 * Built automatically from `shared/tangutSynthCore.ts` by `scripts/build_shared_docs_bundles.mjs`.
 * Preserves the exact `window.VyutpattiSynth` and CommonJS `module.exports` API.
 */
import {
  TARGET_SR,
  assignProsodicTones,
  buildTangutPlan,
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
  type TangutScholarSystem,
  type TangutSynthPrefs,
} from './tangutSynthCore';
import {
  MAX_CACHE,
  clearActiveBtn,
  emitState,
  ensureWasm,
  getAudioContext,
  rt,
  speakCompareSequence,
  speakScholar,
  stopSynth,
  synthRoot,
  type SpeakOptions,
} from './tangutSynthDocsRuntime';

interface VyutpattiSynthApi {
  wasmUrl: string;
  _defaultLookup: ((ch: string) => CharPron | null | undefined) | null;
  setDefaultLookup: (fn: ((ch: string) => CharPron | null | undefined) | null) => void;
  getPrefs: () => TangutSynthPrefs;
  setPrefs: (patch: Partial<TangutSynthPrefs>) => TangutSynthPrefs;
  subscribe: (fn: (state: Record<string, unknown>) => void) => () => void;
  speak: (input: string | { text?: string; reading?: string }, opts?: SpeakOptions) => Promise<Record<string, unknown>>;
  speakScholar: typeof speakScholar;
  speakCompareSequence: typeof speakCompareSequence;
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

function makeScholarKey(char: string, scholar: TangutScholarSystem, rawReading: string): string {
  return `scholar|${scholar}|${rt.prefs.voice}|${rt.prefs.rate}|${char || ''}|${rawReading || ''}`;
}

async function speak(
  input: string | { text?: string; reading?: string },
  opts?: SpeakOptions,
): Promise<Record<string, unknown>> {
  const options = opts || {};
  const text = typeof input === 'string' ? input : input?.text || '';
  const reading = typeof input === 'object' && input?.reading ? input.reading : '';
  const system = options.system || rt.prefs.system;
  const voice = options.voice || rt.prefs.voice;
  const rate = options.rate || rt.prefs.rate;
  const btn = options.button || null;
  const key = `${system}|${voice}|${rate}|${text}|${reading}`;

  if (rt.activeKey === key && (rt.activeSource || btn?.classList.contains('is-loading'))) {
    stopSynth();
    return { stopped: true };
  }

  stopSynth();
  const mySeq = ++rt.playSeq;
  rt.activeKey = key;
  rt.activeBtn = btn;
  if (btn) btn.classList.add('is-loading');

  const ctx = getAudioContext();
  emitState({ status: 'loading', key, text, ipa: '', system, voice });

  try {
    let cached = rt.bufferCache.get(key);
    if (!cached) {
      const lookupChar = options.lookupChar || synthRoot.VyutpattiSynth?._defaultLookup;
      const feet = resolveTextToFeet({ text, reading }, lookupChar, system);
      if (!feet.length) throw new Error('找不到對應的西夏文擬音資料 / No Tangut pronunciation found');
      const e = await ensureWasm(options.wasmUrl || synthRoot.VyutpattiSynth?.wasmUrl);
      if (mySeq !== rt.playSeq) return { cancelled: true };

      const plan = buildTangutPlan(e, feet, { voice, rate });
      const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
      const { pcm, sampleRate } = await renderGesturesToPCM(e, plan, sr, true);
      if (mySeq !== rt.playSeq) return { cancelled: true };

      const audioBuf = ctx.createBuffer(1, pcm.length, sampleRate);
      audioBuf.getChannelData(0).set(pcm);
      cached = { buffer: audioBuf, ipa: plan.ipa };
      if (rt.bufferCache.size >= MAX_CACHE) {
        const oldest = rt.bufferCache.keys().next().value;
        if (oldest !== undefined) rt.bufferCache.delete(oldest);
      }
      rt.bufferCache.set(key, cached);
    }

    if (mySeq !== rt.playSeq) return { cancelled: true };
    if (btn) {
      btn.classList.remove('is-loading');
      btn.classList.add('is-speaking');
    }

    const src = ctx.createBufferSource();
    src.buffer = cached.buffer;
    src.connect(ctx.destination);
    rt.activeSource = src;
    emitState({ status: 'playing', key, text, ipa: cached.ipa, system, voice });

    src.addEventListener('ended', () => {
      if (rt.activeSource === src) {
        rt.activeSource = null;
        rt.activeKey = null;
        clearActiveBtn();
        emitState({ status: 'idle', key: null, text: '', ipa: '' });
      }
    });
    src.start();
    return { playing: true, ipa: cached.ipa, duration: cached.buffer.duration };
  } catch (err) {
    if (mySeq === rt.playSeq) {
      rt.activeKey = null;
      clearActiveBtn();
      emitState({ status: 'error', key: null, text, error: err instanceof Error ? err.message : String(err) });
    }
    throw err;
  }
}

function getPrefs(): TangutSynthPrefs {
  return { ...rt.prefs };
}

function setPrefs(patch: Partial<TangutSynthPrefs>): TangutSynthPrefs {
  rt.prefs = {
    system: patch.system === 'ghc' ? 'ghc' : patch.system === 'gx202411' ? 'gx202411' : rt.prefs.system,
    voice: patch.voice === 'female' ? 'female' : patch.voice === 'male' ? 'male' : rt.prefs.voice,
    rate: patch.rate != null ? Number(patch.rate) : rt.prefs.rate,
    engine: rt.prefs.engine,
  };
  savePrefs(rt.prefs);
  emitState({ status: rt.activeSource ? 'playing' : 'idle', prefs: { ...rt.prefs } });
  return { ...rt.prefs };
}

function subscribe(fn: (state: Record<string, unknown>) => void): () => void {
  rt.listeners.add(fn);
  return () => rt.listeners.delete(fn);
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
  stop: stopSynth,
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

(synthRoot as unknown as { VyutpattiSynth: VyutpattiSynthApi }).VyutpattiSynth = api;

export default api;
