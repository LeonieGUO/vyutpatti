/**
 * Vyutpatti — Desktop React Wrapper for Tangut Articulatory Speech Synthesizer.
 *
 * All phonological parsers (7 scholars), Gong Xun (2025) prosodic tone rules,
 * CHIMERA WASM gesture planning, and studio vocal DSP mastering live in the
 * single shared source of truth: `shared/tangutSynthCore.ts`.
 */
import { assetUrl } from '../generated/projectStats';
import {
  TARGET_SR,
  assignProsodicTones,
  buildTangutPlan,
  loadPrefs,
  parseScholarReading,
  renderGesturesToPCM,
  resolveTextToFeet,
  savePrefs,
  type CharPron,
  type ChimeraExports,
  type ParsedSyllable,
  type TangutPhonSystem,
  type TangutScholarSystem,
  type TangutSpeechEngineMode,
  type TangutSynthPrefs,
  type TangutSynthState,
  type TangutVoiceGender,
} from '../../../shared/tangutSynthCore';

export type {
  TangutPhonSystem,
  TangutScholarSystem,
  TangutVoiceGender,
  TangutSpeechEngineMode,
  TangutSynthPrefs,
  TangutSynthState,
};

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

class TangutSpeechEngine {
  private prefs: TangutSynthPrefs = loadPrefs();
  private wasmExports: ChimeraExports | null = null;
  private wasmPromise: Promise<ChimeraExports> | null = null;
  private pronMap: Map<string, CharPron> | null = null;
  private pronPromise: Promise<Map<string, CharPron>> | null = null;
  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeKey: string | null = null;
  private activeCompareKey: string | null = null;
  private playSeq = 0;
  private cache = new Map<string, { buffer: AudioBuffer; ipa: string; activeEngine: 'chimera' | 'voxfigura'; engineBadge: string }>();
  private voxProbeCache: { checkedAt: number; usable: boolean; enabled: boolean } | null = null;
  private listeners = new Set<(state: TangutSynthState) => void>();
  private state: TangutSynthState = {
    status: 'idle',
    activeKey: null,
    text: '',
    ipa: '',
    system: this.prefs.system,
    voice: this.prefs.voice,
    prefs: { ...this.prefs },
  };

  getState(): TangutSynthState {
    return this.state;
  }

  getPrefs(): TangutSynthPrefs {
    return { ...this.prefs };
  }

  invalidateVoxFiguraCache() {
    this.voxProbeCache = null;
  }

  setPrefs(patch: Partial<TangutSynthPrefs>): TangutSynthPrefs {
    const nextEngine: TangutSpeechEngineMode =
      patch.engine === 'chimera' || patch.engine === 'voxfigura' || patch.engine === 'auto'
        ? patch.engine
        : this.prefs.engine;
    this.prefs = {
      system: patch.system === 'ghc' ? 'ghc' : (patch.system === 'gx202411' ? 'gx202411' : this.prefs.system),
      voice: patch.voice === 'female' ? 'female' : (patch.voice === 'male' ? 'male' : this.prefs.voice),
      rate: patch.rate != null ? Number(patch.rate) : this.prefs.rate,
      engine: nextEngine,
    };
    if (patch.engine) {
      this.voxProbeCache = null;
    }
    savePrefs(this.prefs);
    this.emit({ ...this.state, system: this.prefs.system, voice: this.prefs.voice, prefs: { ...this.prefs } });
    return { ...this.prefs };
  }

  subscribe(fn: (state: TangutSynthState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(next: TangutSynthState) {
    this.state = next;
    for (const fn of this.listeners) {
      try { fn(next); } catch { /* ignore */ }
    }
  }

  private async ensureWasm(): Promise<ChimeraExports> {
    if (this.wasmExports) return this.wasmExports;
    if (this.wasmPromise) return this.wasmPromise;
    this.wasmPromise = (async () => {
      const res = await fetch(assetUrl('wasm/chimera.wasm'));
      if (!res.ok) throw new Error(`無法載入 Chimera WASM 引擎 (HTTP ${res.status})`);
      const bytes = await res.arrayBuffer();
      const mod = await WebAssembly.compile(bytes);
      const inst = await WebAssembly.instantiate(mod, {});
      this.wasmExports = inst.exports as unknown as ChimeraExports;
      return this.wasmExports;
    })();
    this.wasmPromise.catch(() => { this.wasmPromise = null; });
    return this.wasmPromise;
  }

  private async ensurePronMap(): Promise<Map<string, CharPron>> {
    if (this.pronMap) return this.pronMap;
    if (this.pronPromise) return this.pronPromise;
    this.pronPromise = (async () => {
      const res = await fetch(assetUrl('wasm/tangut_pron_map.json'));
      if (!res.ok) throw new Error(`無法載入西夏文擬音表 (HTTP ${res.status})`);
      const raw: Record<string, [string, string]> = await res.json();
      const map = new Map<string, CharPron>();
      for (const [ch, pair] of Object.entries(raw)) {
        map.set(ch, { gx: pair[0] || '', ghc: pair[1] || '' });
      }
      this.pronMap = map;
      return map;
    })();
    this.pronPromise.catch(() => { this.pronPromise = null; });
    return this.pronPromise;
  }


  private getAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  stop() {
    this.playSeq++;
    if (this.activeSource) {
      try { this.activeSource.stop(); } catch { /* ignore */ }
      try { this.activeSource.disconnect(); } catch { /* ignore */ }
      this.activeSource = null;
    }
    this.activeKey = null;
    this.activeCompareKey = null;
    this.emit({
      status: 'idle',
      activeKey: null,
      compareKey: null,
      scholar: null,
      scholarLabel: '',
      text: '',
      ipa: '',
      system: this.prefs.system,
      voice: this.prefs.voice,
      prefs: { ...this.prefs },
    });
  }

  makeKey(text: string, reading?: string): string {
    return `${this.prefs.engine}|${this.prefs.system}|${this.prefs.voice}|${this.prefs.rate}|${text}|${reading || ''}`;
  }

  makeScholarKey(char: string, scholar: TangutScholarSystem, rawReading: string): string {
    return `scholar|${this.prefs.engine}|${scholar}|${this.prefs.voice}|${this.prefs.rate}|${char}|${rawReading}`;
  }

  makeCompareKey(char: string): string {
    return `compare|${char}`;
  }

  private async renderScholarAudio(
    char: string,
    rawReading: string,
    scholar: TangutScholarSystem,
    ctx: AudioContext,
    mySeq: number,
  ): Promise<{ key: string; cached: { buffer: AudioBuffer; ipa: string; activeEngine: 'chimera' | 'voxfigura'; engineBadge: string }; fallbackNotice?: string } | null> {
    const voice = this.prefs.voice;
    const rate = this.prefs.rate;
    const engineMode = this.prefs.engine;
    const key = this.makeScholarKey(char, scholar, rawReading);
    let cached = this.cache.get(key);
    let fallbackNotice: string | undefined;

    if (!cached) {
      const parsed = parseScholarReading(rawReading, scholar, true);
      if (!parsed) throw new Error(`無法解析此學者擬音：${rawReading}`);
      parsed.char = char;
      const feet = [[parsed]];

      let shouldTryVox = false;
      if (engineMode === 'voxfigura') shouldTryVox = true;
      else if (engineMode === 'auto') {
        shouldTryVox = await this.canUseVoxFiguraAuto();
        if (mySeq !== this.playSeq) return null;
      }

      if (shouldTryVox) {
        try {
          const voxRes = await this.synthesizeViaVoxFigura(feet, voice, rate, ctx);
          if (mySeq !== this.playSeq) return null;
          cached = { buffer: voxRes.buffer, ipa: voxRes.ipa, activeEngine: 'voxfigura', engineBadge: voxRes.engineBadge };
        } catch (voxErr) {
          this.voxProbeCache = { checkedAt: Date.now(), usable: false, enabled: true };
          fallbackNotice =
            engineMode === 'voxfigura'
              ? `本機 VoxFigura 未連線（${voxErr instanceof Error ? voxErr.message : '無法連線'}），已自動回退 CHIMERA WASM`
              : '本機 VoxFigura 暫時離線，已自動回退 CHIMERA WASM';
        }
      }

      if (!cached) {
        const e = await this.ensureWasm();
        if (mySeq !== this.playSeq) return null;
        const plan = buildTangutPlan(e, feet, { voice, rate });
        const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
        const { pcm } = await renderGesturesToPCM(e, plan, sr, true);
        if (mySeq !== this.playSeq) return null;
        const audioBuf = ctx.createBuffer(1, pcm.length, sr);
        audioBuf.getChannelData(0).set(pcm);
        cached = { buffer: audioBuf, ipa: plan.ipa, activeEngine: 'chimera', engineBadge: 'CHIMERA WASM' };
      }

      if (this.cache.size >= 64) {
        const oldest = this.cache.keys().next().value;
        if (oldest) this.cache.delete(oldest);
      }
      if (!fallbackNotice) this.cache.set(key, cached);
    }

    return { key, cached, fallbackNotice };
  }

  async speakScholar(char: string, rawReading: string, scholar: TangutScholarSystem, scholarLabel?: string): Promise<void> {
    const key = this.makeScholarKey(char, scholar, rawReading);
    if (this.activeKey === key && !this.activeCompareKey && (this.state.status === 'playing' || this.state.status === 'loading')) {
      this.stop();
      return;
    }

    this.stop();
    const mySeq = ++this.playSeq;
    this.activeKey = key;
    const ctx = this.getAudioContext();
    const label = scholarLabel || scholar;

    this.emit({
      status: 'loading',
      activeKey: key,
      compareKey: null,
      scholar,
      scholarLabel: label,
      text: char || rawReading,
      ipa: '',
      system: this.prefs.system,
      voice: this.prefs.voice,
      prefs: { ...this.prefs },
    });

    try {
      const rendered = await this.renderScholarAudio(char, rawReading, scholar, ctx, mySeq);
      if (!rendered || mySeq !== this.playSeq) return;

      const src = ctx.createBufferSource();
      src.buffer = rendered.cached.buffer;
      src.connect(ctx.destination);
      this.activeSource = src;

      this.emit({
        status: 'playing',
        activeKey: key,
        compareKey: null,
        scholar,
        scholarLabel: label,
        text: char || rawReading,
        ipa: `${label} ${rendered.cached.ipa}`,
        system: this.prefs.system,
        voice: this.prefs.voice,
        activeEngine: rendered.cached.activeEngine,
        engineBadge: rendered.cached.engineBadge,
        fallbackNotice: rendered.fallbackNotice,
        prefs: { ...this.prefs },
      });

      src.addEventListener('ended', () => {
        if (this.activeSource === src) {
          this.activeSource = null;
          this.activeKey = null;
          this.emit({
            status: 'idle',
            activeKey: null,
            compareKey: null,
            scholar: null,
            scholarLabel: '',
            text: '',
            ipa: '',
            system: this.prefs.system,
            voice: this.prefs.voice,
            fallbackNotice: rendered.fallbackNotice,
            prefs: { ...this.prefs },
          });
        }
      });
      src.start();
    } catch (err) {
      if (mySeq === this.playSeq) {
        this.activeKey = null;
        this.emit({
          status: 'error',
          activeKey: null,
          compareKey: null,
          scholar,
          scholarLabel: label,
          text: char || rawReading,
          ipa: '',
          system: this.prefs.system,
          voice: this.prefs.voice,
          error: err instanceof Error ? err.message : String(err),
          prefs: { ...this.prefs },
        });
      }
    }
  }

  async speakCompareSequence(
    char: string,
    items: Array<{ scholar: TangutScholarSystem; label: string; reading: string }>,
    gapMs = 340,
  ): Promise<void> {
    const valid = items.filter((x) => x.reading);
    if (!valid.length) return;
    const cKey = this.makeCompareKey(char);
    if (this.activeCompareKey === cKey) {
      this.stop();
      return;
    }

    this.stop();
    const mySeq = ++this.playSeq;
    this.activeCompareKey = cKey;
    const ctx = this.getAudioContext();

    try {
      for (let i = 0; i < valid.length; i++) {
        if (mySeq !== this.playSeq) return;
        const it = valid[i];
        const sKey = this.makeScholarKey(char, it.scholar, it.reading);
        this.activeKey = sKey;
        this.emit({
          status: 'loading',
          activeKey: sKey,
          compareKey: cKey,
          scholar: it.scholar,
          scholarLabel: it.label,
          text: char || it.reading,
          ipa: `${it.label}…`,
          system: this.prefs.system,
          voice: this.prefs.voice,
          prefs: { ...this.prefs },
        });

        let rendered;
        try {
          rendered = await this.renderScholarAudio(char, it.reading, it.scholar, ctx, mySeq);
        } catch {
          continue;
        }
        if (!rendered || mySeq !== this.playSeq) return;

        await new Promise<void>((resolve) => {
          const src = ctx.createBufferSource();
          src.buffer = rendered.cached.buffer;
          src.connect(ctx.destination);
          this.activeSource = src;
          this.emit({
            status: 'playing',
            activeKey: sKey,
            compareKey: cKey,
            scholar: it.scholar,
            scholarLabel: it.label,
            text: char || it.reading,
            ipa: `${it.label} ${rendered.cached.ipa}`,
            system: this.prefs.system,
            voice: this.prefs.voice,
            activeEngine: rendered.cached.activeEngine,
            engineBadge: rendered.cached.engineBadge,
            fallbackNotice: rendered.fallbackNotice,
            prefs: { ...this.prefs },
          });
          src.addEventListener('ended', () => {
            if (this.activeSource === src) this.activeSource = null;
            resolve();
          });
          src.start();
        });

        if (mySeq !== this.playSeq) return;
        if (i < valid.length - 1 && gapMs > 0) {
          await new Promise((r) => setTimeout(r, gapMs));
        }
      }

      if (mySeq === this.playSeq) {
        this.activeKey = null;
        this.activeCompareKey = null;
        this.emit({
          status: 'idle',
          activeKey: null,
          compareKey: null,
          scholar: null,
          scholarLabel: '',
          text: '',
          ipa: '',
          system: this.prefs.system,
          voice: this.prefs.voice,
          prefs: { ...this.prefs },
        });
      }
    } catch (err) {
      if (mySeq === this.playSeq) {
        this.activeKey = null;
        this.activeCompareKey = null;
        this.emit({
          status: 'error',
          activeKey: null,
          compareKey: null,
          text: char,
          ipa: '',
          system: this.prefs.system,
          voice: this.prefs.voice,
          error: err instanceof Error ? err.message : String(err),
          prefs: { ...this.prefs },
        });
      }
    }
  }

  private async canUseVoxFiguraAuto(): Promise<boolean> {
    const now = Date.now();
    if (this.voxProbeCache && now - this.voxProbeCache.checkedAt < 15_000) {
      return this.voxProbeCache.usable;
    }
    try {
      const res = await fetch('/api/tangut-voice/voxfigura/status');
      if (!res.ok) {
        this.voxProbeCache = { checkedAt: now, usable: false, enabled: false };
        return false;
      }
      const data = await res.json();
      const usable = Boolean(data?.enabled && data?.reachable && (data?.neuralReady || data?.physicalReady));
      this.voxProbeCache = { checkedAt: now, usable, enabled: Boolean(data?.enabled) };
      return usable;
    } catch {
      this.voxProbeCache = { checkedAt: now, usable: false, enabled: false };
      return false;
    }
  }

  private buildIpaDisplay(feet: ParsedSyllable[][]): string {
    const ipaParts: string[] = [];
    for (let fIdx = 0; fIdx < feet.length; fIdx++) {
      const foot = feet[fIdx];
      if (!foot.length) continue;
      const toneSpecs = assignProsodicTones(foot, fIdx, feet.length);
      ipaParts.push(foot.map((syl, sIdx) => syl.ipaDisplay + toneSpecs[sIdx].mark).join('.'));
    }
    return `[${ipaParts.join('  ')}]`;
  }

  private async synthesizeViaVoxFigura(
    feet: ParsedSyllable[][],
    voice: TangutVoiceGender,
    rate: number,
    ctx: AudioContext,
  ): Promise<{ buffer: AudioBuffer; ipa: string; engineBadge: string }> {
    const payloadFeet = feet.map((foot, fIdx) => {
      const toneSpecs = assignProsodicTones(foot, fIdx, feet.length);
      return foot.map((syl, sIdx) => ({
        toneStart: toneSpecs[sIdx].start,
        toneMid: toneSpecs[sIdx].mid,
        toneEnd: toneSpecs[sIdx].end,
        onsetVoicing: syl.onsetVoicing,
        tense: syl.tense,
        enclitic: Boolean(toneSpecs[sIdx].enclitic),
        segments: syl.segments.map((seg) => ({
          ipa: seg.ipa,
          durSec: seg.dur ?? 0,
          role: seg.role,
          aspirated: seg.aspirated,
          vot: seg.vot,
          uvularized: seg.uvularized,
          pharyngeal: seg.pharyngeal,
          retro: seg.retro,
          tense: seg.tense,
          nasalized: seg.nasalized,
          breathy: seg.breathy,
          palatalized: seg.palatalized,
          nasalCoda: seg.nasalCoda,
        })),
      }));
    });

    const res = await fetch('/api/tangut-voice/voxfigura/synthesize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feet: payloadFeet, voice, rate }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok || typeof data?.wavBase64 !== 'string') {
      throw new Error(data?.error || `VoxFigura 本機引擎不可用 (HTTP ${res.status})`);
    }
    const wavBuf = base64ToArrayBuffer(data.wavBase64);
    const audioBuf = await ctx.decodeAudioData(wavBuf.slice(0));
    const msTag = data.modelMs ? ` · ${data.modelMs} ms` : '';
    const badge = `${data.sourceBadge || 'VoxFigura 神經人聲'}${msTag}`;
    return { buffer: audioBuf, ipa: this.buildIpaDisplay(feet), engineBadge: badge };
  }

  async speak(text: string, reading?: string): Promise<void> {
    const system = this.prefs.system;
    const voice = this.prefs.voice;
    const rate = this.prefs.rate;
    const engineMode = this.prefs.engine;
    const key = this.makeKey(text, reading);

    if (this.activeKey === key && (this.state.status === 'playing' || this.state.status === 'loading')) {
      this.stop();
      return;
    }

    this.stop();
    const mySeq = ++this.playSeq;
    this.activeKey = key;
    const ctx = this.getAudioContext();

    this.emit({
      status: 'loading',
      activeKey: key,
      text,
      ipa: '',
      system,
      voice,
      prefs: { ...this.prefs },
    });

    try {
      let cached = this.cache.get(key);
      let fallbackNotice: string | undefined;

      if (!cached) {
        const pmap = await this.ensurePronMap();
        if (mySeq !== this.playSeq) return;

        const feet = resolveTextToFeet({ text, reading: reading || '' }, (ch) => pmap.get(ch), system);
        if (!feet.length) throw new Error('找不到對應的西夏文擬音資料');

        let shouldTryVox = false;
        if (engineMode === 'voxfigura') {
          shouldTryVox = true;
        } else if (engineMode === 'auto') {
          shouldTryVox = await this.canUseVoxFiguraAuto();
          if (mySeq !== this.playSeq) return;
        }

        if (shouldTryVox) {
          try {
            const voxRes = await this.synthesizeViaVoxFigura(feet, voice, rate, ctx);
            if (mySeq !== this.playSeq) return;
            cached = {
              buffer: voxRes.buffer,
              ipa: voxRes.ipa,
              activeEngine: 'voxfigura',
              engineBadge: voxRes.engineBadge,
            };
          } catch (voxErr) {
            this.voxProbeCache = { checkedAt: Date.now(), usable: false, enabled: true };
            fallbackNotice =
              engineMode === 'voxfigura'
                ? `本機 VoxFigura 未連線（${voxErr instanceof Error ? voxErr.message : '無法連線'}），已自動回退 CHIMERA WASM`
                : '本機 VoxFigura 暫時離線，已自動回退 CHIMERA WASM';
          }
        }

        if (!cached) {
          const e = await this.ensureWasm();
          if (mySeq !== this.playSeq) return;

          const plan = buildTangutPlan(e, feet, { voice, rate });
          const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
          const { pcm } = await renderGesturesToPCM(e, plan, sr, true);
          if (mySeq !== this.playSeq) return;

          const audioBuf = ctx.createBuffer(1, pcm.length, sr);
          audioBuf.getChannelData(0).set(pcm);
          cached = {
            buffer: audioBuf,
            ipa: plan.ipa,
            activeEngine: 'chimera',
            engineBadge: 'CHIMERA WASM',
          };
        }

        if (this.cache.size >= 64) {
          const oldest = this.cache.keys().next().value;
          if (oldest) this.cache.delete(oldest);
        }
        if (!fallbackNotice) {
          this.cache.set(key, cached);
        }
      }

      if (mySeq !== this.playSeq) return;
      const src = ctx.createBufferSource();
      src.buffer = cached.buffer;
      src.connect(ctx.destination);
      this.activeSource = src;

      this.emit({
        status: 'playing',
        activeKey: key,
        text,
        ipa: cached.ipa,
        system,
        voice,
        activeEngine: cached.activeEngine,
        engineBadge: cached.engineBadge,
        fallbackNotice,
        prefs: { ...this.prefs },
      });

      src.addEventListener('ended', () => {
        if (this.activeSource === src) {
          this.activeSource = null;
          this.activeKey = null;
          this.emit({
            status: 'idle',
            activeKey: null,
            text: '',
            ipa: '',
            system: this.prefs.system,
            voice: this.prefs.voice,
            fallbackNotice,
            prefs: { ...this.prefs },
          });
        }
      });
      src.start();
    } catch (err) {
      if (mySeq === this.playSeq) {
        this.activeKey = null;
        this.emit({
          status: 'error',
          activeKey: null,
          text,
          ipa: '',
          system,
          voice,
          error: err instanceof Error ? err.message : String(err),
          prefs: { ...this.prefs },
        });
      }
    }
  }
}

export const tangutSynth = new TangutSpeechEngine();
