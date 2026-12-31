/**
 * Vyutpatti — Local VoxFigura Engine Bridge (Optional External Sidecar)
 *
 * Clean HTTP client bridging Vyutpatti's Tangut phonological front-end
 * (GX202411 / GHC + Gong Xun 2025 "First-Ping-Highest" prosodic tone planner)
 * to a user-installed local VoxFigura engine (default http://127.0.0.1:8766; keeps 8765 free for local tangut-glosser).
 *
 * Licensing boundary:
 *  - Zero VoxFigura GPL code or ONNX weights are bundled or redistributed.
 *  - Communicates strictly via VoxFigura's documented local HTTP JSON API
 *    (`GET /health`, `GET /models/local`, `POST /vtl/synthesize`).
 */

import { getSettings } from './storage.js';

export const DEFAULT_VOXFIGURA_URL = 'http://127.0.0.1:8766';
const STEP_HZ = 200;
const SAMPLES_PER_FRAME_48K = 240; // 48000 / 200
const MAX_FRAMES = 60 * STEP_HZ;

// Neutral JD2 19-dim vocal-tract pose strictly inside VoxFigura TRACT19_JD2_MIN..MAX
const NEUTRAL_TRACT_19: readonly number[] = [
  0.5, -4.75, -0.1, -2.5, 0.0, 1.0, 0.5, 0.0,
  0.5, -0.5, 4.5, 0.0, 1.5, 0.5, -1.0, -3.0,
  0.2, 0.2, 0.0,
];

// 8-dim glottis vectors strictly inside VoxFigura GLOTTIS8_MIN..MAX:
// [xb_cm, xt_cm, ca_cm2, lag_rad, ra, ps, fl, shim]
const GLOTTIS_MODAL: readonly number[] = [0.04, 0.04, 0.0, 1.22, 0.0, 0.0, 12.0, 0.0];
const GLOTTIS_TENSE: readonly number[] = [0.015, 0.015, -0.02, 1.05, -0.15, 0.22, 16.0, 0.0];
const GLOTTIS_BREATHY: readonly number[] = [0.09, 0.09, 0.06, 1.35, 0.15, -0.15, 10.0, 0.0];
const GLOTTIS_VOICELESS: readonly number[] = [0.18, 0.18, 0.12, 1.22, -0.6, 0.0, 0.0, 0.0];

export interface VoxFiguraSegmentInput {
  ipa: string;
  durSec: number;
  role: 'prenasal' | 'initial' | 'medial' | 'nucleus' | 'coda' | 'tense_stop';
  aspirated?: boolean;
  vot?: number;
  uvularized?: boolean;
  pharyngeal?: boolean;
  retro?: boolean;
  tense?: boolean;
  nasalized?: boolean;
  breathy?: boolean;
  palatalized?: boolean;
  nasalCoda?: boolean;
}

export interface VoxFiguraSyllableInput {
  toneStart: number;
  toneMid: number;
  toneEnd: number;
  onsetVoicing: 'voiceless' | 'voiced' | 'sonorant';
  tense: boolean;
  enclitic?: boolean;
  segments: VoxFiguraSegmentInput[];
}

export interface VoxFiguraSynthesizeRequest {
  feet: VoxFiguraSyllableInput[][];
  voice: 'male' | 'female';
  rate: number;
  synthMode?: 'neural' | 'physical';
  url?: string;
  token?: string;
}

export interface VoxFiguraStatus {
  reachable: boolean;
  enabled: boolean;
  url: string;
  synthMode: 'neural' | 'physical';
  service?: string;
  neuralReady: boolean;
  physicalReady: boolean;
  ipa2TractLoaded?: boolean;
  tract2VoxLoaded?: boolean;
  latencyMs: number;
  error?: string;
  hint?: string;
}

export interface VoxFiguraSynthesizeResult {
  ok: true;
  wavBase64: string;
  sampleRateHz: number;
  durationS: number;
  modelMs: number;
  sourceBadge: string;
  synthMode: 'neural' | 'physical';
  voiceProfile: string;
}

interface ArticulationSpan {
  ipa: string;
  start_frame: number;
  end_frame: number;
  phase: 'normal' | 'silence' | 'closure' | 'release' | 'aspiration';
}

const STOP_IPA = new Set(['p', 'b', 't', 'd', 'k', 'g', 'ɡ', 'q', 'ɢ']);
const AFFRICATE_IPA = new Set(['ts', 'dz', 'tɕ', 'dʑ', 'tʂ', 'dʐ']);
const VOICELESS_IPA = new Set([
  'p', 't', 'k', 'q', 'ʔ', 'ts', 'tɕ', 'tʂ',
  'f', 's', 'ɕ', 'ʂ', 'x', 'h', 'ɬ',
]);

function normalizeEngineUrl(raw?: string): string {
  const candidate = (raw || '').trim() || DEFAULT_VOXFIGURA_URL;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error(`無效的 VoxFigura 引擎位址：${candidate}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('VoxFigura 引擎位址僅支援 http:// 或 https://');
  }
  return parsed.origin + parsed.pathname.replace(/\/+$/, '');
}

function resolveConnection(overrideUrl?: string, overrideToken?: string) {
  const settings = getSettings();
  const url = normalizeEngineUrl(overrideUrl ?? settings.voxfiguraUrl ?? DEFAULT_VOXFIGURA_URL);
  const token = (
    overrideToken !== undefined
      ? overrideToken
      : (settings.voxfiguraToken || process.env.VOCALCUT_ENGINE_TOKEN || '')
  ).trim();
  const synthMode: 'neural' | 'physical' = settings.voxfiguraSynthMode === 'physical' ? 'physical' : 'neural';
  return { url, token, enabled: Boolean(settings.voxfiguraEnabled), synthMode };
}

function buildHeaders(token: string, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  if (token) headers['X-VoxFigura-Engine-Token'] = token;
  return headers;
}

/** Map a Tangut segment specification into VoxFigura's strict narrow IPA token. */
function toVoxFiguraNarrowIpa(seg: VoxFiguraSegmentInput): string {
  let base = seg.ipa === 'g' ? 'ɡ' : seg.ipa;
  // Normalize CHIMERA-specific combining marks to clean VoxFigura narrow IPA
  if (base === 'ɑ̠') base = 'ɑ';
  if (base === 'ʊ̠') base = 'ʊ';

  if (seg.role === 'nucleus') {
    if (seg.nasalized && !base.includes('\u0303')) base += '\u0303';
    if (seg.uvularized) base += 'ʶ';
    if (seg.retro) base += '˞';
    return base;
  }
  if (seg.role === 'medial') {
    if (seg.pharyngeal) return `${base}ˤ`;
    return base;
  }
  if (seg.role === 'coda') {
    if (seg.nasalCoda) return 'w\u0303';
    return base;
  }
  if (seg.role === 'initial') {
    let out = base;
    if (seg.aspirated && !out.endsWith('ʰ')) out += 'ʰ';
    if (seg.palatalized && !out.includes('ʲ')) out += 'ʲ';
    return out;
  }
  return base;
}

function defaultDurationSec(seg: VoxFiguraSegmentInput): number {
  if (seg.durSec && Number.isFinite(seg.durSec) && seg.durSec > 0.01) {
    return seg.durSec;
  }
  const base = seg.ipa === 'g' ? 'ɡ' : seg.ipa;
  if (STOP_IPA.has(base)) return seg.aspirated ? 0.115 : 0.075;
  if (AFFRICATE_IPA.has(base)) return seg.aspirated ? 0.135 : 0.095;
  if (seg.role === 'initial') return 0.085;
  if (seg.role === 'prenasal') return 0.042;
  if (seg.role === 'medial') return 0.045;
  if (seg.role === 'coda') return 0.052;
  if (seg.role === 'tense_stop') return 0.028;
  return 0.175;
}

/**
 * Compile Vyutpatti Tangut prosodic feet into VoxFigura's 200 Hz M27/M33 control contract
 * (`POST /vtl/synthesize` with `predict_articulation: true`).
 */
export function buildVoxFiguraPayload(req: VoxFiguraSynthesizeRequest) {
  const isFemale = req.voice === 'female';
  const baseF0 = isFemale ? 212 : 124;
  const rate = Math.max(0.55, Math.min(1.6, Number(req.rate) || 0.92));
  const synthMode: 'neural' | 'physical' = req.synthMode === 'physical' ? 'physical' : 'neural';

  const spans: ArticulationSpan[] = [];
  interface FrameMeta {
    voiced: boolean;
    silent: boolean;
    tense: boolean;
    breathy: boolean;
    f0: number;
    pressure: number;
  }
  const frames: FrameMeta[] = [];

  const pushSilence = (ms: number, f0Hz: number) => {
    const n = Math.max(2, Math.round((ms / 1000) * STEP_HZ));
    const start = frames.length;
    for (let i = 0; i < n; i++) {
      frames.push({ voiced: false, silent: true, tense: false, breathy: false, f0: f0Hz, pressure: 0 });
    }
    spans.push({ ipa: 'sil', start_frame: start, end_frame: frames.length, phase: 'silence' });
  };

  pushSilence(60, baseF0);

  for (let fIdx = 0; fIdx < req.feet.length; fIdx++) {
    const foot = req.feet[fIdx];
    if (!foot || !foot.length) continue;
    const isLastFoot = fIdx === req.feet.length - 1;

    for (let sIdx = 0; sIdx < foot.length; sIdx++) {
      const syl = foot[sIdx];
      const isLastSylInFoot = sIdx === foot.length - 1;
      const nextSyl = !isLastSylInFoot ? foot[sIdx + 1] : null;
      const nextStartsWithVowel = Boolean(nextSyl && nextSyl.segments[0]?.role === 'nucleus');
      const enclScale = syl.enclitic ? 0.82 : 1.0;
      const finalLenScale = isLastSylInFoot && !syl.enclitic ? (isLastFoot ? 1.12 : 1.05) : 1.0;

      const onsetMicro = syl.onsetVoicing === 'voiceless' ? 1.032 : (syl.onsetVoicing === 'voiced' ? 0.972 : 1.0);
      const tenseTail = syl.tense ? 0.965 : 1.0;
      const fStart = Math.max(60, baseF0 * syl.toneStart * onsetMicro);
      const fMid = Math.max(60, baseF0 * syl.toneMid);
      const fEnd = Math.max(60, baseF0 * syl.toneEnd * tenseTail);

      // Compute syllable voiced frame range for smooth 3-point F0 interpolation
      const sylStartFrame = frames.length;
      const sylSegSlices: Array<{ start: number; end: number; isNucleusPart: boolean; tense: boolean }> = [];

      for (const seg of syl.segments) {
        if (seg.role === 'tense_stop' && !isLastSylInFoot && !nextStartsWithVowel) {
          continue;
        }
        const narrowIpa = toVoxFiguraNarrowIpa(seg);
        const baseIpa = seg.ipa === 'g' ? 'ɡ' : seg.ipa;
        const lenMul = seg.role === 'nucleus' ? enclScale * finalLenScale : enclScale;
        const durSec = Math.max(0.02, (defaultDurationSec(seg) * lenMul) / rate);
        const totalN = Math.max(3, Math.round(durSec * STEP_HZ));

        const isStop = STOP_IPA.has(baseIpa);
        const isAffr = AFFRICATE_IPA.has(baseIpa);
        const isVoiceless = VOICELESS_IPA.has(baseIpa);
        const isNucleusPart = seg.role === 'nucleus' || seg.role === 'medial' || seg.role === 'coda';
        const segStart = frames.length;

        if ((isStop || isAffr) && seg.role === 'initial') {
          // VoxFigura multi-phase stop/affricate spans (closure -> release [-> aspiration])
          const closureN = Math.max(2, Math.round(totalN * (seg.aspirated ? 0.42 : 0.62)));
          const aspN = seg.aspirated ? Math.max(2, Math.round(totalN * 0.34)) : 0;
          const releaseN = Math.max(2, totalN - closureN - aspN);

          const pClosure = isVoiceless ? 360 : 520;
          const pRelease = isVoiceless ? 680 : 760;
          const cStart = frames.length;
          for (let i = 0; i < closureN; i++) {
            frames.push({
              voiced: !isVoiceless,
              silent: false,
              tense: false,
              breathy: false,
              f0: fStart,
              pressure: pClosure,
            });
          }
          spans.push({ ipa: narrowIpa, start_frame: cStart, end_frame: frames.length, phase: 'closure' });

          const rStart = frames.length;
          for (let i = 0; i < releaseN; i++) {
            frames.push({
              voiced: !isVoiceless,
              silent: false,
              tense: false,
              breathy: false,
              f0: fStart,
              pressure: pRelease,
            });
          }
          spans.push({ ipa: narrowIpa, start_frame: rStart, end_frame: frames.length, phase: 'release' });

          if (aspN > 0) {
            const aStart = frames.length;
            for (let i = 0; i < aspN; i++) {
              frames.push({
                voiced: false,
                silent: false,
                tense: false,
                breathy: true,
                f0: fStart,
                pressure: 540,
              });
            }
            spans.push({ ipa: narrowIpa, start_frame: aStart, end_frame: frames.length, phase: 'aspiration' });
          }
        } else {
          const pVal = seg.role === 'tense_stop'
            ? 240
            : (isVoiceless ? 520 : (seg.role === 'prenasal' ? 660 : 820));
          for (let i = 0; i < totalN; i++) {
            frames.push({
              voiced: !isVoiceless && seg.role !== 'tense_stop',
              silent: false,
              tense: Boolean(seg.tense && seg.role === 'nucleus' && i >= Math.floor(totalN * 0.45)),
              breathy: Boolean(seg.breathy),
              f0: fMid,
              pressure: pVal,
            });
          }
          spans.push({ ipa: narrowIpa, start_frame: segStart, end_frame: frames.length, phase: 'normal' });
        }

        sylSegSlices.push({ start: segStart, end: frames.length, isNucleusPart, tense: Boolean(seg.tense) });
      }

      // Apply smooth Gong Xun (2025) 3-point cosine F0 curve across the syllable's voiced span
      const nucSlices = sylSegSlices.filter((sl) => sl.isNucleusPart);
      const v0 = nucSlices.length ? nucSlices[0].start : sylStartFrame;
      const v1 = nucSlices.length ? nucSlices[nucSlices.length - 1].end : frames.length;
      const vLen = Math.max(1, v1 - v0);

      for (let i = sylStartFrame; i < frames.length; i++) {
        if (i <= v0) {
          frames[i].f0 = fStart;
        } else if (i >= v1) {
          frames[i].f0 = fEnd;
        } else {
          const u = (i - v0) / vLen;
          if (u < 0.48) {
            const t = 0.5 * (1 - Math.cos((Math.PI * u) / 0.48));
            frames[i].f0 = fStart + (fMid - fStart) * t;
          } else {
            const t = 0.5 * (1 - Math.cos((Math.PI * (u - 0.48)) / 0.52));
            frames[i].f0 = fMid + (fEnd - fMid) * t;
          }
        }
      }
    }

    if (!isLastFoot) {
      pushSilence(110, baseF0 * 0.94);
    }
  }

  pushSilence(80, baseF0 * 0.90);

  if (frames.length > MAX_FRAMES) {
    throw new Error(`單次朗讀超過 VoxFigura 60 秒上限（${(frames.length / STEP_HZ).toFixed(1)} 秒），請分段朗讀。`);
  }

  // Smooth F0 & pressure transitions across boundaries (15 ms = 3 frames moving smoothing on pressure)
  const rawPr = frames.map((f) => f.pressure);
  const smoothPr = rawPr.map((_, idx) => {
    const a = rawPr[Math.max(0, idx - 1)];
    const b = rawPr[idx];
    const c = rawPr[Math.min(rawPr.length - 1, idx + 1)];
    return frames[idx].silent ? 0.0 : Math.min(1600, Math.max(0, 0.2 * a + 0.6 * b + 0.2 * c));
  });

  const f0Hz = frames.map((f) => Number(Math.max(55, Math.min(600, f.f0)).toFixed(3)));
  const pressurePa = smoothPr.map((p) => Number(p.toFixed(2)));
  const tractFrames = frames.map(() => [...NEUTRAL_TRACT_19]);
  const glottisFrames = frames.map((f) => {
    if (f.silent || !f.voiced) return [...GLOTTIS_VOICELESS];
    if (f.tense) return [...GLOTTIS_TENSE];
    if (f.breathy) return [...GLOTTIS_BREATHY];
    return [...GLOTTIS_MODAL];
  });

  return {
    speaker: 'JD2',
    synth_mode: synthMode,
    speaker_profile: isFemale ? 'default-female' : 'default-male',
    step_hz: STEP_HZ,
    sample_count: frames.length * SAMPLES_PER_FRAME_48K,
    predict_articulation: true,
    audio_gain: 'peak',
    f0_hz: f0Hz,
    pressure_pa: pressurePa,
    tract_frames: tractFrames,
    glottis_frames: glottisFrames,
    articulation_spans: spans,
  };
}

export async function checkVoxFiguraStatus(
  overrideUrl?: string,
  overrideToken?: string,
): Promise<VoxFiguraStatus> {
  const conn = resolveConnection(overrideUrl, overrideToken);
  const t0 = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2800);

  try {
    const res = await fetch(`${conn.url}/health`, {
      method: 'GET',
      headers: buildHeaders(conn.token, false),
      signal: controller.signal,
    });
    const latencyMs = Date.now() - t0;
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return {
        reachable: false,
        enabled: conn.enabled,
        url: conn.url,
        synthMode: conn.synthMode,
        neuralReady: false,
        physicalReady: false,
        latencyMs,
        error: `HTTP ${res.status}`,
        hint: res.status === 401 || res.status === 403
          ? 'VoxFigura 本機引擎已啟動，但需要正確的引擎令牌（X-VoxFigura-Engine-Token）。'
          : (text.slice(0, 160) || '無法連線至 VoxFigura 本機引擎。'),
      };
    }

    const health = (await res.json()) as Record<string, any>;
    const isVoxFiguraService =
      health?.service === 'vocalcut-engine' ||
      (health?.vtl !== undefined && health?.m27 !== undefined);
    if (!isVoxFiguraService) {
      const otherService =
        typeof health?.engine === 'string'
          ? `tangut-glosser (${health.engine})`
          : (typeof health?.service === 'string' ? health.service : '其他本機服務');
      return {
        reachable: false,
        enabled: conn.enabled,
        url: conn.url,
        synthMode: conn.synthMode,
        neuralReady: false,
        physicalReady: false,
        latencyMs,
        error: `埠號衝突（目前為 ${otherService}）`,
        hint: `${conn.url} 目前執行的是 ${otherService}，並非 VoxFigura 引擎；請將 VoxFigura 啟動於獨立埠號（建議 8766）後填入設定。`,
      };
    }
    const vtlReady = Boolean(health?.vtl?.ready ?? health?.vtl?.available ?? false);
    let neuralReady = Boolean(health?.m27?.ready ?? health?.m27?.tract2vox_ready ?? false);
    let ipa2TractLoaded: boolean | undefined;
    let tract2VoxLoaded: boolean | undefined;

    // Optionally inspect /models/local to confirm IPA2Tract-Lite & Tract2Vox-Lite status
    try {
      const mCtrl = new AbortController();
      const mTimer = setTimeout(() => mCtrl.abort(), 2000);
      const mRes = await fetch(`${conn.url}/models/local`, {
        method: 'GET',
        headers: buildHeaders(conn.token, false),
        signal: mCtrl.signal,
      });
      clearTimeout(mTimer);
      if (mRes.ok) {
        const mData = (await mRes.json()) as Record<string, any>;
        const slots: Array<Record<string, any>> = Array.isArray(mData?.models)
          ? mData.models
          : (Array.isArray(mData?.slots) ? mData.slots : []);
        const ipaSlot = slots.find((s) => s?.name === 'IPA2Tract-Lite');
        const voxSlot = slots.find((s) => s?.name === 'Tract2Vox-Lite');
        if (ipaSlot) ipa2TractLoaded = Boolean(ipaSlot.enabled ?? ipaSlot.loaded ?? ipaSlot.available);
        if (voxSlot) tract2VoxLoaded = Boolean(voxSlot.enabled ?? voxSlot.loaded ?? voxSlot.available);
        if (ipa2TractLoaded !== undefined && tract2VoxLoaded !== undefined) {
          neuralReady = ipa2TractLoaded && tract2VoxLoaded;
        }
      }
    } catch {
      // /models/local is optional; keep health probe result
    }

    return {
      reachable: Boolean(health?.ok),
      enabled: conn.enabled,
      url: conn.url,
      synthMode: conn.synthMode,
      service: typeof health?.service === 'string' ? health.service : 'vocalcut-engine',
      neuralReady,
      physicalReady: vtlReady,
      ipa2TractLoaded,
      tract2VoxLoaded,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - t0;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      reachable: false,
      enabled: conn.enabled,
      url: conn.url,
      synthMode: conn.synthMode,
      neuralReady: false,
      physicalReady: false,
      latencyMs,
      error: isAbort ? '連線逾時' : (err instanceof Error ? err.message : String(err)),
      hint: `未偵測到本機 VoxFigura 引擎（${conn.url}）；朗讀時將自動無縫回退至內建 CHIMERA WASM。`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function synthesizeWithVoxFigura(
  req: VoxFiguraSynthesizeRequest,
): Promise<VoxFiguraSynthesizeResult> {
  if (!Array.isArray(req.feet) || req.feet.length === 0) {
    throw new Error('缺少西夏語音步資料（feet 為空）');
  }
  const conn = resolveConnection(req.url, req.token);
  const payload = buildVoxFiguraPayload({
    ...req,
    synthMode: req.synthMode || conn.synthMode,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(`${conn.url}/vtl/synthesize`, {
      method: 'POST',
      headers: buildHeaders(conn.token, true),
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    if (!res.ok || !data?.ok || typeof data?.wav_base64 !== 'string') {
      const hint =
        res.status === 404
          ? `${conn.url} 未提供 /vtl/synthesize（該埠可能被 tangut-glosser 等其他本機服務佔用，或 VoxFigura 尚未啟動）`
          : (data?.error?.hint || data?.hint || `VoxFigura 合成失敗 (HTTP ${res.status})`);
      throw new Error(hint);
    }
    return {
      ok: true,
      wavBase64: data.wav_base64,
      sampleRateHz: Number(data.sample_rate_hz) || 48000,
      durationS: Number(data.duration_s) || 0,
      modelMs: Number(data.model_ms) || 0,
      sourceBadge: String(data.source_badge || 'VoxFigura Tract2Vox-Lite'),
      synthMode: data.synth_mode === 'physical' ? 'physical' : 'neural',
      voiceProfile: String(data.voice_profile || payload.speaker_profile),
    };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('VoxFigura 本機引擎合成逾時（30 秒），已建議回退 CHIMERA WASM。', { cause: err });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
