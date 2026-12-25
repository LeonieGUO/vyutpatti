/**
 * Vyutpatti — Tangut Articulatory Speech Synthesizer (Chimera WASM + GX202411/GHC)
 *
 * Physical vocal-tract synthesis powered by CHIMERA (MIT License, Jameson Hodge)
 * paired with a Tangut phonological front-end implementing:
 *  - Gong Xun's GX202411 reconstruction & teaching IPA (semakosa/tangut-pronunciation-db)
 *  - Gong Xun (2025) "Tone values of Tangut" (BCL 18.1): citation HL / M and
 *    polysyllabic "First-Ping-Highest" (首平最高) + enclitic lowering prosody
 *  - Gong Hwang-cherng (GHC) reconstruction mode
 *
 * Runs 100% locally in the browser via WebAssembly (0 Token, offline-capable).
 */

export type TangutPhonSystem = 'gx202411' | 'ghc';
export type TangutScholarSystem = 'gx202411' | 'ghc' | 'poly' | 'kyc' | 'miyake' | 'nishida' | 'sof';
export type TangutVoiceGender = 'male' | 'female';
export type TangutSpeechEngineMode = 'auto' | 'chimera' | 'voxfigura';

export interface TangutSynthPrefs {
  system: TangutPhonSystem;
  voice: TangutVoiceGender;
  rate: number;
  engine: TangutSpeechEngineMode;
}

export interface TangutSynthState {
  status: 'idle' | 'loading' | 'playing' | 'error';
  activeKey: string | null;
  compareKey?: string | null;
  scholar?: TangutScholarSystem | null;
  scholarLabel?: string;
  text: string;
  ipa: string;
  system: TangutPhonSystem;
  voice: TangutVoiceGender;
  activeEngine?: 'chimera' | 'voxfigura';
  engineBadge?: string;
  fallbackNotice?: string;
  error?: string;
  prefs: TangutSynthPrefs;
}

interface CharPron {
  gx: string;
  ghc: string;
}

interface SegSpec {
  ipa: string;
  dur?: number;
  aspirated?: boolean;
  vot?: number;
  shortRamp?: boolean;
  palatalized?: boolean;
  nasalized?: boolean;
  breathy?: boolean;
  glide?: number;
  role: 'prenasal' | 'initial' | 'medial' | 'nucleus' | 'coda' | 'tense_stop';
  uvularized?: boolean;
  pharyngeal?: boolean;
  centralize?: boolean;
  retro?: boolean;
  tense?: boolean;
  nasalCoda?: boolean;
  nasalTail?: boolean;
}

interface ParsedSyllable {
  system: TangutScholarSystem | 'generic';
  raw: string;
  tone: 1 | 2;
  toneKnown: boolean;
  customToneContour?: ToneContour | null;
  tense: boolean;
  retro: boolean;
  uvularized: boolean;
  onsetVoicing: 'voiceless' | 'voiced' | 'sonorant';
  ipaDisplay: string;
  segments: SegSpec[];
  char?: string;
  enclitic?: boolean;
}

interface ChimeraGesture {
  t0: number;
  t1: number;
  rampIn: number;
  rampOut: number;
  strength: number;
  speed?: number;
  releaseHold?: number;
  tag?: number;
  targets?: Record<string, number>;
  label?: string;
}

interface ChimeraPlan {
  gestures: ChimeraGesture[];
  segments?: Array<{ ipa: string; t0: number; t1: number; kind: string }>;
  end: number;
}

interface ChimeraExports {
  memory: WebAssembly.Memory;
  chimera_alloc: (n: number) => number;
  chimera_free: (p: number, n: number) => void;
  chimera_call: (p: number, n: number) => number;
  chimera_result_ptr: () => number;
  chimera_result_len: () => number;
  engine_new: (sr: number) => number;
  engine_free: (h: number) => void;
  engine_set_body: (h: number, female: number, child: number) => void;
  engine_values: (h: number) => number;
  engine_set_source: (h: number) => void;
  engine_records: (h: number) => number;
  engine_schedule: (h: number, count: number, lead: number, replace: number) => number;
  engine_render: (h: number, n: number) => number;
}

const GESTURE_RECORD = 272;
const MAX_RENDER = 4096;
const MAX_SCHEDULE = 4000;
const TARGET_SR = 48000;
const STORAGE_KEY = 'vyutpatti_tangut_synth_prefs_v1';

const CONTROL_KEYS = [
  'jaw', 'tbX', 'tbY', 'ttX', 'ttY', 'ttCurl', 'root', 'lipAp', 'lipProt', 'lipWidth',
  'labiodental', 'velum', 'larynx', 'epilarynx', 'ventricular', 'lateral', 'dorsum',
  'abduction', 'closure', 'breath', 'f0', 'vibrato',
] as const;
const KEY_INDEX: Record<string, number> = Object.fromEntries(CONTROL_KEYS.map((k, i) => [k, i]));

const ENCLITIC_CHARS = new Set([
  '𗧓', '𘂆', '𗋽', '𘓐', '𗫂', '𗗙', '𗐱', '𘕿', '𗭪', '𗌭', '𘓺', '𗡼',
]);

const DEFAULT_PREFS: TangutSynthPrefs = {
  system: 'gx202411',
  voice: 'male',
  rate: 0.92,
  engine: 'auto',
};

function loadPrefs(): TangutSynthPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const p = JSON.parse(raw);
    const engine: TangutSpeechEngineMode =
      p.engine === 'chimera' || p.engine === 'voxfigura' || p.engine === 'auto' ? p.engine : 'auto';
    return {
      system: p.system === 'ghc' ? 'ghc' : 'gx202411',
      voice: p.voice === 'female' ? 'female' : 'male',
      rate: [0.72, 0.92, 1.08].includes(Number(p.rate)) ? Number(p.rate) : 0.92,
      engine,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

function savePrefs(p: TangutSynthPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

function isTangutChar(ch: string): boolean {
  if (!ch) return false;
  const cp = ch.codePointAt(0) || 0;
  return (cp >= 0x17000 && cp <= 0x187ff) || (cp >= 0x18d00 && cp <= 0x18d7f);
}

function extractTangutUnits(text: string): string[][] {
  const phrases: string[][] = [];
  let cur: string[] = [];
  for (const ch of String(text || '')) {
    if (isTangutChar(ch)) {
      cur.push(ch);
    } else if (/[\s，。、；：！？「」『』（）()[\]【】.,;:!?\-—·/|]/.test(ch)) {
      if (cur.length) {
        phrases.push(cur);
        cur = [];
      }
    }
  }
  if (cur.length) phrases.push(cur);
  return phrases;
}

function chunkPhrase(chars: string[]): string[][] {
  if (chars.length <= 5) return [chars];
  const chunks: string[][] = [];
  let i = 0;
  while (i < chars.length) {
    const rem = chars.length - i;
    if (rem <= 4) {
      chunks.push(chars.slice(i));
      break;
    }
    if (rem === 5) {
      chunks.push(chars.slice(i, i + 2));
      chunks.push(chars.slice(i + 2));
      break;
    }
    let step = 3;
    if (i + 3 < chars.length && ENCLITIC_CHARS.has(chars[i + 3]) && rem !== 6) {
      step = 4;
    }
    chunks.push(chars.slice(i, i + step));
    i += step;
  }
  return chunks;
}

// -------------------- GX202411 Parser --------------------

const GX_REGEX =
  /^(?:(m|n|ŋ)(?=[pbtdkgqfvsznmŋlrwyh]|ts|dz))?(ts\u0301h|ts\u0323h|tsh|ts\u0301|ts\u0323|dz\u0301|dz\u0323|ts|dz|ph|th|kh|qh|g\u0307h|gh|lh|ll|vw|s\u0301|s\u0323|z\u0301|z\u0323|g\u0307|n\u0323|[pbtdfvkmngqszlrhywŋ])?(w)?(y)?(a)?(uo|uə|[aeiouə])(\u0331)?$/;

interface InitialDef {
  ipa: string;
  disp: string;
  aspirated?: boolean;
  vot?: number;
  breathy?: boolean;
  dur?: number;
  extraGlide?: string;
}

const GX_INITIAL_TABLE: Record<string, InitialDef> = {
  'ts\u0301h': { ipa: 'tɕ', disp: 'tɕʰ', aspirated: true, vot: 0.064 },
  'ts\u0323h': { ipa: 'tʂ', disp: 'tʂʰ', aspirated: true, vot: 0.064 },
  tsh: { ipa: 'ts', disp: 'tsʰ', aspirated: true, vot: 0.064 },
  'ts\u0301': { ipa: 'tɕ', disp: 'tɕ', aspirated: false },
  'ts\u0323': { ipa: 'tʂ', disp: 'tʂ', aspirated: false },
  'dz\u0301': { ipa: 'dʑ', disp: 'dʑ' },
  'dz\u0323': { ipa: 'dʐ', disp: 'dʐ' },
  ts: { ipa: 'ts', disp: 'ts', aspirated: false },
  dz: { ipa: 'dz', disp: 'dz' },
  ph: { ipa: 'p', disp: 'pʰ', aspirated: true, vot: 0.062 },
  th: { ipa: 't', disp: 'tʰ', aspirated: true, vot: 0.062 },
  kh: { ipa: 'k', disp: 'kʰ', aspirated: true, vot: 0.066 },
  qh: { ipa: 'q', disp: 'qʰ', aspirated: true, vot: 0.070 },
  'g\u0307h': { ipa: 'ʁ', disp: 'ʁ' },
  gh: { ipa: 'ɣ', disp: 'ɣ' },
  lh: { ipa: 'ɬ', disp: 'ɬ' },
  ll: { ipa: 'ɮ', disp: 'ɮ' },
  vw: { ipa: 'ʋ', disp: 'β̞ʷ', extraGlide: 'w' },
  's\u0301': { ipa: 'ɕ', disp: 'ɕ' },
  's\u0323': { ipa: 'ʂ', disp: 'ʂ' },
  'z\u0301': { ipa: 'ʑ', disp: 'ʑ' },
  'z\u0323': { ipa: 'ʐ', disp: 'ʐ' },
  'g\u0307': { ipa: 'ɢ', disp: 'ɢ' },
  'n\u0323': { ipa: 'ɳ', disp: 'ɳ' },
  p: { ipa: 'p', disp: 'p', aspirated: false },
  b: { ipa: 'b', disp: 'b' },
  t: { ipa: 't', disp: 't', aspirated: false },
  d: { ipa: 'd', disp: 'd' },
  k: { ipa: 'k', disp: 'k', aspirated: false },
  g: { ipa: 'g', disp: 'ɡ' },
  q: { ipa: 'q', disp: 'q', aspirated: false },
  f: { ipa: 'f', disp: 'f' },
  v: { ipa: 'ʋ', disp: 'ʋ' },
  m: { ipa: 'm', disp: 'm' },
  n: { ipa: 'n', disp: 'n' },
  ŋ: { ipa: 'ɴ', disp: 'ɴ' },
  s: { ipa: 's', disp: 's' },
  z: { ipa: 'z', disp: 'z' },
  l: { ipa: 'l', disp: 'l' },
  r: { ipa: 'ɻ', disp: 'ɻ' },
  h: { ipa: 'h', disp: 'h' },
  y: { ipa: 'j', disp: 'j' },
  w: { ipa: 'w', disp: 'ɦw', breathy: true },
};

const VOICELESS_OBSTRUENT_IPA = new Set([
  'p', 't', 'k', 'q', 'ts', 'tɕ', 'tʂ', 'f', 's', 'ɕ', 'ʂ', 'x', 'h', 'ɬ',
]);
const VOICED_OBSTRUENT_IPA = new Set([
  'b', 'd', 'g', 'ɢ', 'dz', 'dʑ', 'dʐ', 'v', 'z', 'ʑ', 'ʐ', 'ɣ', 'ʁ', 'ɮ', 'ɦ',
]);

function classifyOnsetVoicing(ipa?: string): 'voiceless' | 'voiced' | 'sonorant' {
  if (!ipa) return 'sonorant';
  if (VOICELESS_OBSTRUENT_IPA.has(ipa)) return 'voiceless';
  if (VOICED_OBSTRUENT_IPA.has(ipa)) return 'voiced';
  return 'sonorant';
}

function parseGX202411(rawReading: string, isPhraseStart: boolean): ParsedSyllable | null {
  let s = String(rawReading || '').normalize('NFD').trim();
  if (!s) return null;
  s = s.replace(/\u00b7/g, '').replace(/\u03b3/g, 'gh');
  s = s.replace(/[()[\]]/g, '').split(/[/,;，]/)[0].trim();
  if (!s) return null;

  let tone: 1 | 2 = 2;
  let toneKnown = true;
  if (s.endsWith('¹') || s.endsWith('1')) { tone = 1; s = s.slice(0, -1); }
  else if (s.endsWith('²') || s.endsWith('2')) { tone = 2; s = s.slice(0, -1); }
  else if (s.endsWith('?')) { tone = 2; toneKnown = false; s = s.slice(0, -1); }

  let retro = false;
  if (s.endsWith('r') && s.length > 1) {
    retro = true;
    s = s.slice(0, -1);
    if (s.startsWith('r') && s.length > 1 && !'aeiouə'.includes(s[1])) {
      s = s.slice(1);
    }
  }

  let tense = false;
  if (s.endsWith('h') && s.length > 1) {
    tense = true;
    s = s.slice(0, -1);
  }

  let nasalCoda = false;
  let velarCoda = false;
  if (s.endsWith('m\u0323')) {
    nasalCoda = true;
    s = s.slice(0, -2);
  } else if (s.endsWith('w') && s.length > 1 && /[aeiouə]/.test(s.slice(0, -1))) {
    velarCoda = true;
    s = s.slice(0, -1);
  }

  const m = s.match(GX_REGEX);
  if (!m) return null;
  const [, preNasal, initKey, medW, medY, medA, vowelKey, uvulMark] = m;
  const uvularized = Boolean(uvulMark);

  const segs: SegSpec[] = [];
  let disp = '';

  const isGeminateNasal =
    (preNasal === 'm' && initKey === 'm') ||
    (preNasal === 'n' && initKey === 'n') ||
    (preNasal === 'ŋ' && initKey === 'ŋ');

  if (preNasal && !isGeminateNasal) {
    let pnIpa = preNasal;
    if (preNasal === 'ŋ' && (initKey === 'q' || initKey === 'qh' || initKey === 'g\u0307' || initKey === 'g\u0307h')) {
      pnIpa = 'ɴ';
    }
    segs.push({ ipa: pnIpa, dur: 0.042, shortRamp: true, role: 'prenasal' });
    disp += pnIpa;
  }

  let onsetVoicing: 'voiceless' | 'voiced' | 'sonorant' = 'sonorant';
  if (initKey) {
    const def = GX_INITIAL_TABLE[initKey];
    if (def) {
      let ipa = def.ipa;
      if (ipa === 'l' && uvularized) ipa = 'ɫ';
      onsetVoicing = classifyOnsetVoicing(ipa);
      const seg: SegSpec = { ipa, role: 'initial' };
      if (def.aspirated !== undefined) seg.aspirated = def.aspirated;
      if (def.vot) seg.vot = def.vot;
      if (def.breathy) seg.breathy = true;
      if (medY && ipa !== 'j' && ipa !== 'tɕ' && ipa !== 'dʑ' && ipa !== 'ɕ' && ipa !== 'ʑ') {
        seg.palatalized = true;
      }
      if (isGeminateNasal) {
        seg.dur = 0.115;
        disp += def.disp;
      }
      segs.push(seg);
      disp += def.disp;
      if (def.extraGlide) {
        segs.push({ ipa: def.extraGlide, dur: 0.044, glide: 0.036, role: 'medial' });
      }
    }
  } else if (isPhraseStart) {
    segs.push({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
    disp += 'ʔ';
  }

  if (medW) { segs.push({ ipa: 'w', dur: 0.048, glide: 0.038, role: 'medial' }); disp += 'w'; }
  if (medY) { segs.push({ ipa: 'j', dur: initKey ? 0.038 : 0.046, glide: 0.034, role: 'medial' }); disp += 'j'; }
  if (medA) {
    const onIpa = (vowelKey === 'i' || vowelKey === 'u' || vowelKey === 'ə') ? 'ə' : 'ɐ';
    segs.push({ ipa: onIpa, dur: 0.046, glide: 0.042, role: 'medial', uvularized: true, pharyngeal: true });
    disp += (vowelKey === 'i' || vowelKey === 'u' || vowelKey === 'ə') ? 'ɜ̯ˤ' : 'a̯ˤ';
  }

  const baseVowelDur = tense ? 0.145 : (nasalCoda || velarCoda ? 0.155 : 0.185);
  if (vowelKey === 'uo') {
    segs.push({ ipa: 'u', dur: 0.068, role: 'nucleus', centralize: true, retro, tense, nasalTail: nasalCoda });
    segs.push({ ipa: 'o', dur: 0.115, glide: 0.055, role: 'nucleus', centralize: true, retro, tense, nasalTail: nasalCoda });
    disp += 'ʉ͡ɵ';
  } else if (vowelKey === 'uə') {
    segs.push({ ipa: 'u', dur: 0.065, role: 'nucleus', centralize: true, retro, tense });
    segs.push({ ipa: 'ɨ', dur: 0.115, glide: 0.055, role: 'nucleus', retro, tense });
    disp += 'ʉ͡ɨ';
  } else {
    let vIpa = 'ɐ';
    let vDisp = 'ɐ';
    let centralize = false;
    if (!uvularized) {
      if (vowelKey === 'a') { vIpa = 'ɐ'; vDisp = 'ɐ'; }
      else if (vowelKey === 'e') { vIpa = 'e'; vDisp = 'e'; }
      else if (vowelKey === 'i') { vIpa = 'i'; vDisp = 'i'; }
      else if (vowelKey === 'o') { vIpa = 'o'; vDisp = 'ɵ'; centralize = true; }
      else if (vowelKey === 'u') { vIpa = 'u'; vDisp = 'ʉ'; centralize = true; }
      else if (vowelKey === 'ə') { vIpa = 'ɨ'; vDisp = 'ɨ'; }
    } else {
      if (vowelKey === 'a') { vIpa = 'ɑ̠'; vDisp = 'ɑʶ'; }
      else if (vowelKey === 'e') { vIpa = 'ɛ'; vDisp = 'ɛ̠ʶ'; }
      else if (vowelKey === 'i') { vIpa = 'ɪ'; vDisp = 'ɪʶ'; }
      else if (vowelKey === 'o') { vIpa = 'ɔ'; vDisp = 'ɔʶ'; }
      else if (vowelKey === 'u') { vIpa = 'ʊ̠'; vDisp = 'ʊʶ'; }
      else if (vowelKey === 'ə') { vIpa = 'ʌ'; vDisp = 'ʌʶ'; }
    }
    if (velarCoda && vowelKey === 'i' && uvularized) {
      vIpa = 'ə';
      vDisp = 'əʶ';
    }
    segs.push({
      ipa: vIpa,
      dur: baseVowelDur,
      role: 'nucleus',
      uvularized,
      centralize,
      retro,
      tense,
      nasalized: nasalCoda ? true : undefined,
    });
    disp += vDisp;
  }

  if (retro) disp += '˞';

  if (velarCoda) {
    const codaIpa = (vowelKey === 'o' && !uvularized) ? 'w' : 'ɰ';
    segs.push({ ipa: codaIpa, dur: 0.056, role: 'coda', uvularized, retro });
    disp += codaIpa;
  }
  if (nasalCoda) {
    segs.push({ ipa: 'w', dur: 0.062, role: 'coda', nasalCoda: true, uvularized, retro });
    disp += 'w̃';
  }
  if (retro && !velarCoda && !nasalCoda) {
    segs.push({ ipa: 'ɻ', dur: 0.030, shortRamp: true, role: 'coda', retro: true });
  }
  if (tense) {
    segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' });
    disp += 'ˀ';
  }

  return { system: 'gx202411', raw: rawReading, tone, toneKnown, tense, retro, uvularized, onsetVoicing, ipaDisplay: disp, segments: segs };
}

// -------------------- GHC Parser --------------------

const GHC_REGEX =
  /^(ts\u0301h|tsh|ts\u0301|dz\u0301|ts|dz|ph|th|kh|qh|lh|s\u0301|z\u0301|n\u0323|[pbtdfvkmngqszlrhywŋxɣ\u02d1\ua78f])?(j)?(i)?(w)?(i)?([aeiouɨə][\u0303\u0323\u0331\u02d1]*)+$/;

const GHC_INITIAL_TABLE: Record<string, InitialDef> = {
  'ts\u0301h': { ipa: 'tɕ', disp: 'tɕʰ', aspirated: true, vot: 0.064 },
  tsh: { ipa: 'ts', disp: 'tsʰ', aspirated: true, vot: 0.064 },
  'ts\u0301': { ipa: 'tɕ', disp: 'tɕ', aspirated: false },
  'dz\u0301': { ipa: 'dʑ', disp: 'dʑ' },
  ts: { ipa: 'ts', disp: 'ts', aspirated: false },
  dz: { ipa: 'dz', disp: 'dz' },
  ph: { ipa: 'p', disp: 'pʰ', aspirated: true, vot: 0.062 },
  th: { ipa: 't', disp: 'tʰ', aspirated: true, vot: 0.062 },
  kh: { ipa: 'k', disp: 'kʰ', aspirated: true, vot: 0.066 },
  qh: { ipa: 'q', disp: 'qʰ', aspirated: true, vot: 0.068 },
  lh: { ipa: 'ɬ', disp: 'ɬ' },
  's\u0301': { ipa: 'ɕ', disp: 'ɕ' },
  'z\u0301': { ipa: 'ʑ', disp: 'ʑ' },
  'n\u0323': { ipa: 'ɳ', disp: 'ɳ' },
  '\u02d1': { ipa: 'ʔ', disp: 'ʔ', dur: 0.034 },
  '\ua78f': { ipa: 'ʔ', disp: 'ʔ', dur: 0.034 },
  p: { ipa: 'p', disp: 'p', aspirated: false },
  b: { ipa: 'b', disp: 'b' },
  t: { ipa: 't', disp: 't', aspirated: false },
  d: { ipa: 'd', disp: 'd' },
  k: { ipa: 'k', disp: 'k', aspirated: false },
  g: { ipa: 'g', disp: 'ɡ' },
  q: { ipa: 'q', disp: 'q', aspirated: false },
  f: { ipa: 'f', disp: 'f' },
  v: { ipa: 'v', disp: 'v' },
  m: { ipa: 'm', disp: 'm' },
  n: { ipa: 'n', disp: 'n' },
  ŋ: { ipa: 'ŋ', disp: 'ŋ' },
  s: { ipa: 's', disp: 's' },
  z: { ipa: 'z', disp: 'z' },
  l: { ipa: 'l', disp: 'l' },
  r: { ipa: 'ɻ', disp: 'r' },
  h: { ipa: 'h', disp: 'h' },
  x: { ipa: 'x', disp: 'x' },
  ɣ: { ipa: 'ɣ', disp: 'ɣ' },
  j: { ipa: 'j', disp: 'j' },
  y: { ipa: 'j', disp: 'j' },
  w: { ipa: 'w', disp: 'w' },
};

function parseGHC(rawReading: string, isPhraseStart: boolean): ParsedSyllable | null {
  let s = String(rawReading || '').normalize('NFD').trim();
  if (!s) return null;
  s = s.replace(/[()[\]]/g, '').split(/[/,;，]/)[0].trim();
  if (!s) return null;

  let tone: 1 | 2 = 2;
  let toneKnown = true;
  if (s.endsWith('¹') || s.endsWith('1')) { tone = 1; s = s.slice(0, -1); }
  else if (s.endsWith('²') || s.endsWith('2')) { tone = 2; s = s.slice(0, -1); }
  else if (s.endsWith('?')) { tone = 2; toneKnown = false; s = s.slice(0, -1); }

  let retro = false;
  if (s.endsWith('r') && s.length > 1) {
    retro = true;
    s = s.slice(0, -1);
  }

  let nasalCoda = false;
  let coda = '';
  if (s.endsWith('m\u0323')) {
    nasalCoda = true;
    s = s.slice(0, -2);
  } else if (s.length > 1 && (s.endsWith('j') || s.endsWith('w')) && /[aeiouɨə]/.test(s.slice(0, -1))) {
    coda = s.slice(-1);
    s = s.slice(0, -1);
  }

  const m = s.match(GHC_REGEX);
  if (!m) return null;
  const [, initKey, medJ, medI1, medW, medI2] = m;

  const prefixLen = (initKey || '').length + (medJ || '').length + (medI1 || '').length + (medW || '').length + (medI2 || '').length;
  const vowelPart = s.slice(prefixLen);

  const tense = vowelPart.includes('\u0323');
  const nasalized = vowelPart.includes('\u0303') || nasalCoda;
  const bareVowels = vowelPart.replace(/[\u0303\u0323\u0331\u02d1]/g, '');
  const longV = vowelPart.includes('\u02d1') || vowelPart.includes('\u0331') || /([aeiouɨə])\1/.test(bareVowels);

  const segs: SegSpec[] = [];
  let disp = '';

  let onsetVoicing: 'voiceless' | 'voiced' | 'sonorant' = 'sonorant';
  if (initKey) {
    const def = GHC_INITIAL_TABLE[initKey];
    if (def) {
      onsetVoicing = classifyOnsetVoicing(def.ipa);
      const seg: SegSpec = { ipa: def.ipa, role: 'initial' };
      if (def.aspirated !== undefined) seg.aspirated = def.aspirated;
      if (def.vot) seg.vot = def.vot;
      if (def.dur) seg.dur = def.dur;
      if ((medJ || medI1) && def.ipa !== 'j' && def.ipa !== 'tɕ' && def.ipa !== 'dʑ' && def.ipa !== 'ɕ' && def.ipa !== 'ʑ') {
        seg.palatalized = true;
      }
      segs.push(seg);
      disp += def.disp;
    }
  } else if (isPhraseStart) {
    segs.push({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
    disp += 'ʔ';
  }

  if (medJ) { segs.push({ ipa: 'j', dur: initKey ? 0.038 : 0.044, glide: 0.034, role: 'medial' }); disp += 'j'; }
  if (medI1) { segs.push({ ipa: 'ɪ', dur: 0.042, glide: 0.038, role: 'medial' }); disp += 'i̯'; }
  if (medW) { segs.push({ ipa: 'w', dur: 0.048, glide: 0.038, role: 'medial' }); disp += 'w'; }
  if (medI2) { segs.push({ ipa: 'ɪ', dur: 0.042, glide: 0.038, role: 'medial' }); disp += 'i̯'; }

  const uniqueV: string[] = [];
  for (const ch of bareVowels) {
    if (!uniqueV.length || uniqueV[uniqueV.length - 1] !== ch) uniqueV.push(ch);
  }
  const baseDur = (tense ? 0.145 : 0.18) * (longV ? 1.32 : 1.0);
  uniqueV.forEach((v, idx) => {
    segs.push({
      ipa: v,
      dur: uniqueV.length > 1 ? baseDur * 0.55 : baseDur,
      glide: idx > 0 ? 0.05 : undefined,
      role: 'nucleus',
      nasalized: nasalized ? true : undefined,
      retro,
      tense,
    });
    disp += v + (nasalized ? '\u0303' : '');
  });
  if (longV) disp += 'ː';
  if (retro) disp += '˞';

  if (coda === 'j') { segs.push({ ipa: 'j', dur: 0.050, role: 'coda', retro }); disp += 'j'; }
  else if (coda === 'w') { segs.push({ ipa: 'w', dur: 0.055, role: 'coda', retro }); disp += 'w'; }
  if (retro) segs.push({ ipa: 'ɻ', dur: 0.030, shortRamp: true, role: 'coda', retro: true });
  if (tense) { segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' }); disp += 'ˀ'; }

  return { system: 'ghc', raw: rawReading, tone, toneKnown, tense, retro, uvularized: false, onsetVoicing, ipaDisplay: disp, segments: segs };
}

// -------------------- Additional Scholar Parsers (Poly 2026 / Kyc / Sof / Miyake / Nishida) --------------------

const POLY_PRE_INITIAL: Record<string, string> = {
  'ᵐ': 'm', 'ⁿ': 'n', 'ᵑ': 'ŋ', 'ᶮ': 'ɲ', 'ᶯ': 'ɳ', 'ᶰ': 'ɴ',
  'ᶠ': 'f', 'ᵛ': 'v', 'ˢ': 's', 'ᶻ': 'z', 'ˣ': 'x', 'ᵈ': 'd', 'ʳ': 'ɻ',
};
const POLY_INITIALS: Array<[string, string, string, boolean | undefined]> = [
  ['tʃ', 'tʃ', 'tʃ', false], ['dʒ', 'dʒ', 'dʒ', undefined],
  ['tʂ', 'tʂ', 'tʂ', false], ['dʐ', 'dʐ', 'dʐ', undefined],
  ['ts', 'ts', 'ts', false], ['dz', 'dz', 'dz', undefined],
  ['p', 'p', 'p', false], ['b', 'b', 'b', undefined],
  ['t', 't', 't', false], ['d', 'd', 'd', undefined],
  ['k', 'k', 'k', false], ['g', 'g', 'ɡ', undefined],
  ['q', 'q', 'q', false], ['ɢ', 'ɢ', 'ɢ', undefined],
  ['ʔ', 'ʔ', 'ʔ', undefined], ['f', 'f', 'f', undefined], ['v', 'v', 'v', undefined],
  ['s', 's', 's', undefined], ['z', 'z', 'z', undefined],
  ['ʃ', 'ʃ', 'ʃ', undefined], ['ʒ', 'ʒ', 'ʒ', undefined],
  ['ʂ', 'ʂ', 'ʂ', undefined], ['ʐ', 'ʐ', 'ʐ', undefined],
  ['x', 'x', 'x', undefined], ['ɣ', 'ɣ', 'ɣ', undefined],
  ['χ', 'χ', 'χ', undefined], ['ʁ', 'ʁ', 'ʁ', undefined],
  ['h', 'h', 'h', undefined], ['ɦ', 'ɦ', 'ɦ', undefined],
  ['ɬ', 'ɬ', 'ɬ', undefined], ['m', 'm', 'm', undefined], ['n', 'n', 'n', undefined],
  ['ɳ', 'ɳ', 'ɳ', undefined], ['ŋ', 'ŋ', 'ŋ', undefined],
  ['l', 'l', 'l', undefined], ['r', 'ɻ', 'r', undefined], ['ɻ', 'ɻ', 'ɻ', undefined],
  ['j', 'j', 'j', undefined], ['w', 'w', 'w', undefined],
];
const POLY_VOWELS = new Set(['a', 'ɑ', 'e', 'ɛ', 'i', 'ɨ', 'ɯ', 'o', 'ɔ', 'ɤ', 'u', 'ʉ', 'ʊ', 'ə']);

function parsePoly2026(rawReading: string, isPhraseStart: boolean): ParsedSyllable | null {
  let s = String(rawReading || '').normalize('NFD').trim();
  if (!s) return null;
  s = s.replace(/\s+(?=[\u0300-\u036f])/g, '').replace(/[()[\]]/g, '').split(/[/,;，]/)[0].trim();
  if (!s) return null;

  let tone: 1 | 2 = 2;
  let toneKnown = false;
  let customToneContour: ToneContour | null = null;
  if (s.includes('\u0302')) {
    tone = 1; toneKnown = true;
    customToneContour = { start: 1.27, mid: 1.12, end: 0.85, mark: '˥˨', isPeak: true };
  } else if (s.includes('\u030b')) {
    tone = 1; toneKnown = true;
    customToneContour = { start: 1.33, mid: 1.31, end: 1.24, mark: '˥˥', isPeak: true };
  } else if (s.includes('\u0301')) {
    tone = 1; toneKnown = true;
    customToneContour = { start: 1.10, mid: 1.19, end: 1.27, mark: '˦˥', isPeak: true };
  } else if (s.includes('\u0300')) {
    tone = 2; toneKnown = true;
    customToneContour = { start: 0.94, mid: 0.88, end: 0.82, mark: '˨˩', isPeak: true };
  }
  s = s.replace(/[\u0300\u0301\u0302\u030b]/g, '');

  const segs: SegSpec[] = [];
  let disp = '';
  let pos = 0;

  let initVelarized = false;
  while (pos < s.length) {
    if (s[pos] === 'ˠ') {
      initVelarized = true;
      disp += 'ˠ';
      pos++;
    } else if (POLY_PRE_INITIAL[s[pos]]) {
      const pi = POLY_PRE_INITIAL[s[pos]];
      segs.push({ ipa: pi, dur: 0.038, shortRamp: true, role: 'prenasal' });
      disp += s[pos];
      pos++;
    } else if (s[pos] === 'ɳ' && (s.startsWith('dʐ', pos + 1) || s.startsWith('tʂ', pos + 1))) {
      segs.push({ ipa: 'ɳ', dur: 0.040, shortRamp: true, role: 'prenasal' });
      disp += 'ɳ';
      pos++;
    } else break;
  }

  let onsetVoicing: 'voiceless' | 'voiced' | 'sonorant' = 'sonorant';
  let hasInitial: boolean | 'done' = false;
  for (const [tok, ipa, d, asp] of POLY_INITIALS) {
    if (s.startsWith(tok, pos)) {
      hasInitial = true;
      pos += tok.length;
      let isAsp = asp;
      let extraDisp = d;
      while (pos < s.length) {
        if (s[pos] === 'ʰ') { isAsp = true; extraDisp += 'ʰ'; pos++; }
        else if (s[pos] === 'ˠ') { initVelarized = true; extraDisp += 'ˠ'; pos++; }
        else if (s[pos] === 'ᵈ') {
          segs.push({ ipa: ipa === 'l' && initVelarized ? 'ɫ' : ipa, dur: 0.042, shortRamp: true, role: 'prenasal' });
          disp += extraDisp;
          segs.push({ ipa: 'd', role: 'initial' });
          onsetVoicing = 'voiced';
          disp += 'ᵈ';
          pos++;
          hasInitial = 'done';
          break;
        } else break;
      }
      if (hasInitial !== 'done') {
        const finalIpa = ipa === 'l' && initVelarized ? 'ɫ' : ipa;
        onsetVoicing = classifyOnsetVoicing(finalIpa);
        const seg: SegSpec = { ipa: finalIpa, role: 'initial' };
        if (isAsp !== undefined) seg.aspirated = isAsp;
        if (isAsp) seg.vot = 0.064;
        if (finalIpa === 'ɦ') seg.breathy = true;
        segs.push(seg);
        disp += extraDisp;
      }
      break;
    }
  }
  if (!hasInitial && isPhraseStart) {
    segs.push({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
    disp += 'ʔ';
  }

  while (pos < s.length) {
    const ch = s[pos];
    if ((ch === 'w' || ch === 'j' || ch === 'ɻ' || ch === 'ɥ' || ch === 'r') && pos + 1 < s.length) {
      const next = s[pos + 1];
      if (POLY_VOWELS.has(next) || next === 'w' || next === 'j' || next === 'ɻ' || next === 'ɥ') {
        const mIpa = ch === 'r' ? 'ɻ' : ch;
        segs.push({ ipa: mIpa, dur: 0.044, glide: 0.036, role: 'medial' });
        disp += ch;
        pos++;
        continue;
      }
    }
    break;
  }

  const nucList: Array<{ v: string; vNasal: boolean; vTense: boolean; vRetro: boolean }> = [];
  let tense = false;
  let retro = false;
  let nasalized = false;
  while (pos < s.length && POLY_VOWELS.has(s[pos])) {
    const v = s[pos];
    pos++;
    let vNasal = false;
    let vTense = false;
    let vRetro = false;
    while (pos < s.length) {
      const mk = s[pos];
      if (mk === '\u0303') { vNasal = true; nasalized = true; pos++; }
      else if (mk === '\u0323') { vTense = true; tense = true; pos++; }
      else if (mk === '˞') { vRetro = true; retro = true; pos++; }
      else break;
    }
    nucList.push({ v, vNasal, vTense, vRetro });
  }
  if (!nucList.length) return null;

  const baseDur = tense ? 0.145 : 0.185;
  nucList.forEach((nv, idx) => {
    segs.push({
      ipa: nv.v,
      dur: nucList.length > 1 ? baseDur * 0.56 : baseDur,
      glide: idx > 0 ? 0.048 : undefined,
      role: 'nucleus',
      nasalized: nv.vNasal || nasalized ? true : undefined,
      retro: nv.vRetro || retro,
      tense: nv.vTense || tense,
      uvularized: initVelarized,
    });
    disp += nv.v + (nv.vNasal ? '\u0303' : '') + (nv.vRetro ? '˞' : '');
  });

  while (pos < s.length) {
    const ch = s[pos];
    pos++;
    if (ch === '˞') { retro = true; disp += '˞'; continue; }
    if (ch === '\u0303') { nasalized = true; continue; }
    if (ch === '\u0323') { tense = true; continue; }
    if (ch === 'ᵑ' || ch === 'ŋ') { segs.push({ ipa: 'ŋ', dur: 0.062, role: 'coda', retro }); disp += 'ŋ'; }
    else if (ch === 'ᶮ') { segs.push({ ipa: 'ɲ', dur: 0.060, role: 'coda', retro }); disp += 'ɲ'; }
    else if (ch === 'ᶯ') { segs.push({ ipa: 'ɳ', dur: 0.060, role: 'coda', retro }); disp += 'ɳ'; }
    else if (ch === 'ᶰ') { segs.push({ ipa: 'ɴ', dur: 0.062, role: 'coda', retro }); disp += 'ɴ'; }
    else if (ch === 'n' || ch === 'm') { segs.push({ ipa: ch, dur: 0.060, role: 'coda', retro }); disp += ch; }
    else if (ch === 'ɣ') { segs.push({ ipa: 'ɣ', dur: 0.058, role: 'coda', retro }); disp += 'ɣ'; }
    else if (ch === 'ˠ') { segs.push({ ipa: 'ɰ', dur: 0.052, role: 'coda', retro }); disp += 'ɰ'; }
    else if (ch === 'w' || ch === 'j') { segs.push({ ipa: ch, dur: 0.054, role: 'coda', retro }); disp += ch; }
    else if (ch === 'r' || ch === 'ɻ') { retro = true; segs.push({ ipa: 'ɻ', dur: 0.048, role: 'coda', retro: true }); disp += 'ɻ'; }
    else if (ch === 'ˀ' || ch === 'ʔ') { tense = true; segs.push({ ipa: 'ʔ', dur: 0.028, shortRamp: true, role: 'tense_stop' }); disp += 'ˀ'; }
  }
  if (retro && !segs.some((x) => x.role === 'coda')) {
    segs.push({ ipa: 'ɻ', dur: 0.030, shortRamp: true, role: 'coda', retro: true });
  }
  if (tense && !segs.some((x) => x.role === 'tense_stop')) {
    segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' });
    disp += 'ˀ';
  }

  return { system: 'poly', raw: rawReading, tone, toneKnown, customToneContour, tense, retro, uvularized: initVelarized, onsetVoicing, ipaDisplay: disp, segments: segs };
}

const MIYAKE_INITIALS: Array<[string, string, string, boolean | undefined, number]> = [
  ['chh', 'tɕ', 'tɕʰ', true, 0.064],
  ['tsh', 'ts', 'tsʰ', true, 0.064],
  ['ch', 'tɕ', 'tɕ', false, 0],
  ['sh', 'ɕ', 'ɕ', undefined, 0],
  ['zh', 'ʑ', 'ʑ', undefined, 0],
  ['ts', 'ts', 'ts', false, 0],
  ['dz', 'dz', 'dz', undefined, 0],
  ['ph', 'p', 'pʰ', true, 0.062],
  ['th', 't', 'tʰ', true, 0.062],
  ['kh', 'k', 'kʰ', true, 0.066],
  ['gh', 'ɣ', 'ɣ', undefined, 0],
  ['lh', 'ɬ', 'ɬ', undefined, 0],
  ['ng', 'ŋ', 'ŋ', undefined, 0],
  ['j', 'dʑ', 'dʑ', undefined, 0],
  ['p', 'p', 'p', false, 0], ['b', 'b', 'b', undefined, 0],
  ['t', 't', 't', false, 0], ['d', 'd', 'd', undefined, 0],
  ['k', 'k', 'k', false, 0], ['g', 'g', 'ɡ', undefined, 0],
  ['v', 'ʋ', 'ʋ', undefined, 0], ['m', 'm', 'm', undefined, 0],
  ['n', 'n', 'n', undefined, 0], ['s', 's', 's', undefined, 0],
  ['z', 'z', 'z', undefined, 0], ['l', 'l', 'l', undefined, 0],
  ['r', 'ɻ', 'r', undefined, 0], ['h', 'h', 'h', undefined, 0],
  ['w', 'w', 'w', undefined, 0],
];

function parseMiyake2019(rawReading: string, isPhraseStart: boolean): ParsedSyllable | null {
  let s = String(rawReading || '').trim();
  if (!s || s.includes('???')) return null;
  let tone: 1 | 2 = 2;
  let toneKnown = false;
  if (s.startsWith('¹')) { tone = 1; toneKnown = true; s = s.slice(1); }
  else if (s.startsWith('²')) { tone = 2; toneKnown = true; s = s.slice(1); }
  else if (s.startsWith('⁰') || s.startsWith('⁴')) { tone = 2; toneKnown = false; s = s.slice(1); }

  s = s.replace(/[₁₂₃₄]+$/, '').replace(/\?/g, '').trim();
  if (!s) return null;

  let longV = false;
  let tense = false;
  while (s.endsWith("'") || s.endsWith('q')) {
    if (s.endsWith("'")) { longV = true; s = s.slice(0, -1); }
    else if (s.endsWith('q')) { tense = true; s = s.slice(0, -1); }
  }
  if (!s) return null;

  const segs: SegSpec[] = [];
  let disp = '';
  let pos = 0;
  let onsetVoicing: 'voiceless' | 'voiced' | 'sonorant' = 'sonorant';

  let hasInit = false;
  for (const [tok, ipa, d, asp, vot] of MIYAKE_INITIALS) {
    if (s.startsWith(tok, pos)) {
      hasInit = true;
      pos += tok.length;
      onsetVoicing = classifyOnsetVoicing(ipa);
      const seg: SegSpec = { ipa, role: 'initial' };
      if (asp !== undefined) seg.aspirated = asp;
      if (vot) seg.vot = vot;
      segs.push(seg);
      disp += d;
      break;
    }
  }
  if (!hasInit && isPhraseStart) {
    segs.push({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
    disp += 'ʔ';
  }

  if (pos < s.length && s[pos] === 'w' && pos + 1 < s.length && /[aeiouy]/.test(s[pos + 1])) {
    segs.push({ ipa: 'w', dur: 0.048, glide: 0.038, role: 'medial' });
    disp += 'w';
    pos++;
  }

  const vowels: string[] = [];
  while (pos < s.length && /[aeiouy]/.test(s[pos])) {
    vowels.push(s[pos] === 'y' ? 'ɨ' : s[pos]);
    pos++;
  }
  if (!vowels.length) return null;

  let coda = s.slice(pos);
  let retro = false;
  if (coda.endsWith('r')) { retro = true; coda = coda.slice(0, -1); }

  const baseDur = (tense ? 0.145 : 0.180) * (longV ? 1.30 : 1.0);
  vowels.forEach((v, idx) => {
    segs.push({
      ipa: v,
      dur: vowels.length > 1 ? baseDur * 0.56 : baseDur,
      glide: idx > 0 ? 0.048 : undefined,
      role: 'nucleus',
      retro,
      tense,
    });
    disp += v;
  });
  if (longV) disp += 'ː';
  if (retro) disp += '˞';

  for (const c of coda) {
    if (c === 'n' || c === 'm' || c === 'w' || c === 'j') {
      segs.push({ ipa: c, dur: 0.058, role: 'coda', retro });
      disp += c;
    }
  }
  if (retro) segs.push({ ipa: 'ɻ', dur: 0.032, shortRamp: true, role: 'coda', retro: true });
  if (tense) { segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' }); disp += 'ˀ'; }

  return { system: 'miyake', raw: rawReading, tone, toneKnown, tense, retro, uvularized: false, onsetVoicing, ipaDisplay: disp, segments: segs };
}

const KYCSOF_INITIALS: Array<[string, string, string, boolean | undefined, number]> = [
  ['ts\u0301h', 'tɕ', 'tɕʰ', true, 0.064],
  ['tsh', 'ts', 'tsʰ', true, 0.064],
  ['ts\u0301', 'tɕ', 'tɕ', false, 0],
  ['dz\u0301', 'dʑ', 'dʑ', undefined, 0],
  ['ts', 'ts', 'ts', false, 0],
  ['dz', 'dz', 'dz', undefined, 0],
  ['ph', 'p', 'pʰ', true, 0.062],
  ['th', 't', 'tʰ', true, 0.062],
  ['kh', 'k', 'kʰ', true, 0.066],
  ['lh', 'ɬ', 'ɬ', undefined, 0],
  ['s\u0301', 'ɕ', 'ɕ', undefined, 0],
  ['z\u0301', 'ʑ', 'ʑ', undefined, 0],
  ['z\u0300', 'ʑ', 'ʑ', undefined, 0],
  ['\ua78f', 'ʔ', 'ʔ', undefined, 0],
  ['?', 'ʔ', 'ʔ', undefined, 0],
  ['p', 'p', 'p', false, 0], ['b', 'b', 'b', undefined, 0],
  ['t', 't', 't', false, 0], ['d', 'd', 'd', undefined, 0],
  ['k', 'k', 'k', false, 0], ['g', 'g', 'ɡ', undefined, 0],
  ['f', 'f', 'f', undefined, 0], ['v', 'v', 'v', undefined, 0],
  ['m', 'm', 'm', undefined, 0], ['n', 'n', 'n', undefined, 0],
  ['ŋ', 'ŋ', 'ŋ', undefined, 0], ['s', 's', 's', undefined, 0],
  ['z', 'z', 'z', undefined, 0], ['l', 'l', 'l', undefined, 0],
  ['r', 'ɻ', 'r', undefined, 0], ['h', 'h', 'h', undefined, 0],
  ['x', 'x', 'x', undefined, 0], ['ɣ', 'ɣ', 'ɣ', undefined, 0],
  ['j', 'j', 'j', undefined, 0], ['w', 'w', 'w', undefined, 0],
];
const KYCSOF_VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'ɪ', 'ɯ', 'ə', 'ɨ']);

function parseKycSof(rawReading: string, scholar: 'kyc' | 'sof', isPhraseStart: boolean): ParsedSyllable | null {
  let s = String(rawReading || '').normalize('NFD').trim();
  if (!s) return null;
  s = s.replace(/\(\?\)/g, '').replace(/[()[\]]/g, '').split(/[/,;，]/)[0].trim();
  if (!s) return null;

  let tone: 1 | 2 = 2;
  let toneKnown = false;
  if (s.endsWith('¹') || s.endsWith('1')) { tone = 1; toneKnown = true; s = s.slice(0, -1); }
  else if (s.endsWith('²') || s.endsWith('2')) { tone = 2; toneKnown = true; s = s.slice(0, -1); }
  if (!s) return null;

  const segs: SegSpec[] = [];
  let disp = '';
  let pos = 0;

  if (/^(mb|nd|ng|nts|ndz|n[td][sz]\u0301|ld)/.test(s)) {
    const pn = s[0] === 'm' ? 'm' : (s[0] === 'l' ? 'l' : (s.startsWith('ng') ? 'ŋ' : 'n'));
    segs.push({ ipa: pn, dur: 0.042, shortRamp: true, role: 'prenasal' });
    disp += pn;
    pos = 1;
  }

  let onsetVoicing: 'voiceless' | 'voiced' | 'sonorant' = 'sonorant';
  let hasInit = false;
  for (const [tok, ipa, d, asp, vot] of KYCSOF_INITIALS) {
    if (s.startsWith(tok, pos)) {
      hasInit = true;
      pos += tok.length;
      onsetVoicing = classifyOnsetVoicing(ipa);
      const seg: SegSpec = { ipa, role: 'initial' };
      if (asp !== undefined) seg.aspirated = asp;
      if (vot) seg.vot = vot;
      if (ipa === 'ʔ') seg.dur = 0.032;
      segs.push(seg);
      disp += d;
      break;
    }
  }
  if (!hasInit && isPhraseStart) {
    segs.push({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
    disp += 'ʔ';
  }

  while (pos < s.length) {
    if ((s[pos] === 'i' || s[pos] === 'ɪ') && pos + 1 < s.length && (s[pos + 1] === '\u032f' || s[pos + 1] === '\u032d')) {
      segs.push({ ipa: 'j', dur: 0.042, glide: 0.034, role: 'medial' });
      disp += 'i̯';
      pos += 2;
    } else if (s[pos] === 'w' && pos + 1 < s.length && KYCSOF_VOWELS.has(s[pos + 1])) {
      segs.push({ ipa: 'w', dur: 0.048, glide: 0.038, role: 'medial' });
      disp += 'w';
      pos++;
    } else if (s[pos] === 'j' && pos + 1 < s.length && KYCSOF_VOWELS.has(s[pos + 1])) {
      segs.push({ ipa: 'j', dur: 0.040, glide: 0.034, role: 'medial' });
      disp += 'j';
      pos++;
    } else break;
  }

  const nucList: Array<{ v: string; vTense: boolean; vLong: boolean; vNasal: boolean }> = [];
  let tense = false;
  let longV = false;
  let nasalized = false;
  while (pos < s.length && KYCSOF_VOWELS.has(s[pos])) {
    const v = s[pos];
    pos++;
    let vTense = false;
    let vLong = false;
    let vNasal = false;
    while (pos < s.length && /[\u0300-\u036f]/.test(s[pos])) {
      const mk = s[pos];
      if (mk === '\u0323') { vTense = true; tense = true; }
      else if (mk === '\u0304' || mk === '\u0302') { vLong = true; longV = true; }
      else if (mk === '\u0303') { vNasal = true; nasalized = true; }
      pos++;
    }
    nucList.push({ v, vTense, vLong, vNasal });
  }
  if (!nucList.length) return null;

  let retro = false;
  const codaStr = s.slice(pos);
  const baseDur = (tense ? 0.145 : 0.180) * (longV ? 1.28 : 1.0);
  nucList.forEach((nv, idx) => {
    segs.push({
      ipa: nv.v,
      dur: nucList.length > 1 ? baseDur * 0.56 : baseDur,
      glide: idx > 0 ? 0.048 : undefined,
      role: 'nucleus',
      nasalized: nv.vNasal || nasalized ? true : undefined,
      tense: nv.vTense || tense,
    });
    disp += nv.v + (nv.vNasal ? '\u0303' : '');
  });
  if (longV) disp += 'ː';

  for (const c of codaStr) {
    if (c === 'n' || c === 'm' || c === 'ŋ' || c === 'w' || c === 'j') {
      segs.push({ ipa: c, dur: 0.058, role: 'coda' });
      disp += c;
    } else if (c === 'r') {
      retro = true;
      segs.push({ ipa: 'ɻ', dur: 0.044, role: 'coda', retro: true });
      disp += 'r';
    }
  }
  if (tense) { segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' }); disp += 'ˀ'; }

  return { system: scholar, raw: rawReading, tone, toneKnown, tense, retro, uvularized: false, onsetVoicing, ipaDisplay: disp, segments: segs };
}

const NISHIDA_INITIALS: Array<[string, string, string, boolean | undefined, number]> = [
  ['ts\u030ch', 'tʃ', 'tʃʰ', true, 0.064],
  ['ts\u0301h', 'tɕ', 'tɕʰ', true, 0.064],
  ['tsh', 'ts', 'tsʰ', true, 0.064],
  ['ts\u030c', 'tʃ', 'tʃ', false, 0],
  ['ts\u0301', 'tɕ', 'tɕ', false, 0],
  ['dz\u030c', 'dʒ', 'dʒ', undefined, 0],
  ['dz\u0301', 'dʑ', 'dʑ', undefined, 0],
  ['ᴄ\u030c', 'tʃ', 'tʃ', false, 0],
  ['c\u030c', 'tʃ', 'tʃ', false, 0],
  ['ts', 'ts', 'ts', false, 0],
  ['dz', 'dz', 'dz', undefined, 0],
  ['ph', 'p', 'pʰ', true, 0.062],
  ['th', 't', 'tʰ', true, 0.062],
  ['kh', 'k', 'kʰ', true, 0.066],
  ['lh', 'ɬ', 'ɬ', undefined, 0],
  ['s\u030c', 'ʃ', 'ʃ', undefined, 0],
  ['z\u030c', 'ʒ', 'ʒ', undefined, 0],
  ['n\u030c', 'ɲ', 'ɲ', undefined, 0],
  ['ʙ', 'b', 'b', undefined, 0],
  ['ᴛ', 't', 't', false, 0],
  ['ᴄ', 'ts', 'ts', false, 0],
  ['ʟ', 'ɭ', 'ɭ', undefined, 0],
  ['ꜰ', 'v', 'v', undefined, 0],
  ['ʜ', 'ɦ', 'ɦ', undefined, 0],
  ['ł', 'ɬ', 'ɬ', undefined, 0],
  ['ȵ', 'ɲ', 'ɲ', undefined, 0],
  ['ȶ', 'tɕ', 'tɕ', false, 0],
  ['ʔ', 'ʔ', 'ʔ', undefined, 0],
  ['ɢ', 'ɢ', 'ɢ', undefined, 0],
  ['ʁ', 'ʁ', 'ʁ', undefined, 0],
  ['ɣ', 'ɣ', 'ɣ', undefined, 0],
  ['ɦ', 'ɦ', 'ɦ', undefined, 0],
  ['ŋ', 'ŋ', 'ŋ', undefined, 0],
  ['ɱ', 'ɱ', 'ɱ', undefined, 0],
  ['p', 'p', 'p', false, 0], ['b', 'b', 'b', undefined, 0],
  ['t', 't', 't', false, 0], ['d', 'd', 'd', undefined, 0],
  ['k', 'k', 'k', false, 0], ['g', 'g', 'ɡ', undefined, 0],
  ['q', 'q', 'q', false, 0], ['f', 'f', 'f', undefined, 0],
  ['v', 'v', 'v', undefined, 0], ['m', 'm', 'm', undefined, 0],
  ['n', 'n', 'n', undefined, 0], ['s', 's', 's', undefined, 0],
  ['z', 'z', 'z', undefined, 0], ['l', 'l', 'l', undefined, 0],
  ['r', 'ɻ', 'r', undefined, 0], ['h', 'h', 'h', undefined, 0],
  ['x', 'x', 'x', undefined, 0], ['j', 'j', 'j', undefined, 0],
  ['w', 'w', 'w', undefined, 0],
];
const NISHIDA_VOWELS = new Set(['a', 'ɑ', 'e', 'ɛ', 'ə', 'i', 'ɪ', 'ɨ', 'o', 'ɔ', 'u', 'ʉ', 'ᴜ', 'y']);

function parseNishida1966(rawReading: string, isPhraseStart: boolean): ParsedSyllable | null {
  let s = String(rawReading || '').normalize('NFD').trim();
  if (!s) return null;
  s = s.replace(/\(\?\)/g, '').replace(/^[–-]+/, '').replace(/[()[\]?]/g, '').split(/[/,;，–]/)[0].trim();
  if (!s) return null;

  let tone: 1 | 2 = 2;
  let toneKnown = false;
  if (s.endsWith('¹') || s.endsWith('1')) { tone = 1; toneKnown = true; s = s.slice(0, -1); }
  else if (s.endsWith('²') || s.endsWith('2')) { tone = 2; toneKnown = true; s = s.slice(0, -1); }
  if (!s) return null;

  let breathyCoda = false;
  if (s.length > 1 && (s.endsWith('ɦ') || (s.endsWith('h') && NISHIDA_VOWELS.has(s[s.length - 2])))) {
    breathyCoda = true;
    s = s.slice(0, -1);
  }

  const segs: SegSpec[] = [];
  let disp = '';
  let pos = 0;

  if (s[pos] === 'ⁿ') {
    segs.push({ ipa: 'n', dur: 0.038, shortRamp: true, role: 'prenasal' });
    disp += 'ⁿ';
    pos++;
  } else if (/^(mb|nd|ŋg|ŋɣ|ng|nts|ndz|nh|nr|ɱv|ɣk|n\u030cz\u030c|ʁz)/.test(s.slice(pos))) {
    const sub = s.slice(pos);
    if (sub.startsWith('n\u030c')) {
      segs.push({ ipa: 'ɲ', dur: 0.040, shortRamp: true, role: 'prenasal' });
      disp += 'ɲ';
      pos += 2;
    } else {
      const pn = sub[0] === 'm' ? 'm'
        : (sub[0] === 'ɱ' ? 'ɱ'
        : (sub[0] === 'ŋ' || sub.startsWith('ng') ? 'ŋ'
        : (sub[0] === 'ʁ' ? 'ʁ'
        : (sub[0] === 'ɣ' ? 'ɣ' : 'n'))));
      segs.push({ ipa: pn, dur: 0.040, shortRamp: true, role: 'prenasal' });
      disp += pn;
      pos += 1;
    }
  }

  let onsetVoicing: 'voiceless' | 'voiced' | 'sonorant' = 'sonorant';
  let hasInit = false;
  for (const [tok, ipa, d, asp, vot] of NISHIDA_INITIALS) {
    if (s.startsWith(tok, pos)) {
      hasInit = true;
      pos += tok.length;
      onsetVoicing = classifyOnsetVoicing(ipa);
      const seg: SegSpec = { ipa, role: 'initial' };
      if (asp !== undefined) seg.aspirated = asp;
      if (vot) seg.vot = vot;
      if (ipa === 'ɦ') seg.breathy = true;
      segs.push(seg);
      disp += d;
      break;
    }
  }
  if (!hasInit && isPhraseStart) {
    segs.push({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
    disp += 'ʔ';
  }

  while (pos < s.length) {
    if (s[pos] === 'i' && pos + 1 < s.length && s[pos + 1] === '\u030c') {
      segs.push({ ipa: 'j', dur: 0.042, glide: 0.034, role: 'medial' });
      disp += 'j';
      pos += 2;
    } else if (s[pos] === 'ʸ') {
      segs.push({ ipa: 'j', dur: 0.038, glide: 0.032, role: 'medial' });
      disp += 'ʲ';
      pos++;
    } else if (s[pos] === 'ʷ') {
      segs.push({ ipa: 'w', dur: 0.044, glide: 0.036, role: 'medial' });
      disp += 'ʷ';
      pos++;
    } else if ((s[pos] === 'w' || s[pos] === 'j') && pos + 1 < s.length && NISHIDA_VOWELS.has(s[pos + 1])) {
      segs.push({ ipa: s[pos], dur: 0.044, glide: 0.036, role: 'medial' });
      disp += s[pos];
      pos++;
    } else break;
  }

  const nucList: Array<{ v: string; vNasal: boolean; vTense: boolean }> = [];
  let tense = false;
  let nasalized = false;
  while (pos < s.length && NISHIDA_VOWELS.has(s[pos])) {
    let v = s[pos];
    if (v === 'ᴜ') v = 'ʊ';
    pos++;
    let vNasal = false;
    let vTense = false;
    while (pos < s.length && /[\u0300-\u036f]/.test(s[pos])) {
      const mk = s[pos];
      if (mk === '\u0303') { vNasal = true; nasalized = true; }
      else if (mk === '\u0323') { vTense = true; tense = true; }
      pos++;
    }
    nucList.push({ v, vNasal, vTense });
  }
  if (!nucList.length) return null;

  const baseDur = tense ? 0.145 : 0.175;
  nucList.forEach((nv, idx) => {
    segs.push({
      ipa: nv.v,
      dur: nucList.length > 1 ? baseDur * 0.56 : baseDur,
      glide: idx > 0 ? 0.048 : undefined,
      role: 'nucleus',
      nasalized: nv.vNasal || nasalized ? true : undefined,
      tense: nv.vTense || tense,
    });
    disp += nv.v + (nv.vNasal ? '\u0303' : '');
  });

  let retro = false;
  const rem = s.slice(pos);
  for (const c of rem) {
    if (c === 'w' || c === 'j' || c === 'n' || c === 'm' || c === 'ŋ') {
      segs.push({ ipa: c, dur: 0.056, role: 'coda' });
      disp += c;
    } else if (c === 'r') {
      retro = true;
      segs.push({ ipa: 'ɻ', dur: 0.044, role: 'coda', retro: true });
      disp += 'r';
    } else if (c === 'ɦ' || c === 'h') {
      breathyCoda = true;
    }
  }
  if (breathyCoda) { segs.push({ ipa: 'ɦ', dur: 0.052, breathy: true, role: 'coda' }); disp += 'ɦ'; }
  if (tense) { segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' }); disp += 'ˀ'; }

  return { system: 'nishida', raw: rawReading, tone, toneKnown, tense, retro, uvularized: false, onsetVoicing, ipaDisplay: disp, segments: segs };
}

function parseGenericIPA(rawReading: string, scholar: TangutScholarSystem | 'generic', isPhraseStart: boolean): ParsedSyllable | null {
  const clean = String(rawReading || '').normalize('NFD').replace(/[()[\]?¹²⁰⁴₁₂₃₄\-\s]/g, '').trim();
  if (!clean) return null;
  const tone: 1 | 2 = String(rawReading || '').includes('¹') ? 1 : 2;
  const segs: SegSpec[] = [];
  let disp = '';
  const vSet = new Set(['a', 'ɑ', 'ɐ', 'e', 'ɛ', 'ə', 'i', 'ɪ', 'ɨ', 'ɯ', 'o', 'ɔ', 'ɤ', 'u', 'ʉ', 'ʊ', 'y']);
  const cMap: Record<string, string> = {
    p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'g', q: 'q', 'ɢ': 'ɢ', 'ʔ': 'ʔ',
    f: 'f', v: 'v', s: 's', z: 'z', 'ʃ': 'ʃ', 'ʒ': 'ʒ', 'ɕ': 'ɕ', 'ʑ': 'ʑ', 'ʂ': 'ʂ', 'ʐ': 'ʐ',
    x: 'x', 'ɣ': 'ɣ', 'χ': 'χ', 'ʁ': 'ʁ', h: 'h', 'ɦ': 'ɦ', 'ɬ': 'ɬ', 'ɮ': 'ɮ',
    m: 'm', n: 'n', 'ɳ': 'ɳ', 'ɲ': 'ɲ', 'ŋ': 'ŋ', 'ɴ': 'ɴ', l: 'l', r: 'ɻ', 'ɻ': 'ɻ', j: 'j', w: 'w',
  };
  let hasVowel = false;
  for (const ch of clean) {
    if (vSet.has(ch)) {
      hasVowel = true;
      segs.push({ ipa: ch, dur: 0.165, role: 'nucleus' });
      disp += ch;
    } else if (cMap[ch]) {
      segs.push({ ipa: cMap[ch], role: hasVowel ? 'coda' : 'initial', dur: hasVowel ? 0.055 : undefined });
      disp += cMap[ch];
    }
  }
  if (!segs.length) return null;
  if (!hasVowel) {
    segs.push({ ipa: 'ə', dur: 0.13, role: 'nucleus' });
    disp += 'ə';
  }
  if (segs[0].role === 'nucleus' && isPhraseStart) {
    segs.unshift({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
  }
  return { system: scholar, raw: rawReading, tone, toneKnown: false, tense: false, retro: false, uvularized: false, onsetVoicing: classifyOnsetVoicing(segs[0].ipa), ipaDisplay: disp, segments: segs };
}

function parseScholarReading(rawReading: string, scholar: TangutScholarSystem, isPhraseStart: boolean): ParsedSyllable | null {
  if (!rawReading) return null;
  if (scholar === 'gx202411') return parseGX202411(rawReading, isPhraseStart) || parseGHC(rawReading, isPhraseStart) || parseGenericIPA(rawReading, 'gx202411', isPhraseStart);
  if (scholar === 'ghc') return parseGHC(rawReading, isPhraseStart) || parseGX202411(rawReading, isPhraseStart) || parseGenericIPA(rawReading, 'ghc', isPhraseStart);
  if (scholar === 'poly') return parsePoly2026(rawReading, isPhraseStart) || parseGenericIPA(rawReading, 'poly', isPhraseStart);
  if (scholar === 'miyake') return parseMiyake2019(rawReading, isPhraseStart) || parseGenericIPA(rawReading, 'miyake', isPhraseStart);
  if (scholar === 'kyc' || scholar === 'sof') return parseKycSof(rawReading, scholar, isPhraseStart) || parseGenericIPA(rawReading, scholar, isPhraseStart);
  if (scholar === 'nishida') return parseNishida1966(rawReading, isPhraseStart) || parseGenericIPA(rawReading, 'nishida', isPhraseStart);
  return parseGenericIPA(rawReading, scholar, isPhraseStart);
}

function parseReading(rawReading: string, system: TangutPhonSystem, isPhraseStart: boolean): ParsedSyllable | null {
  if (system === 'ghc') return parseGHC(rawReading, isPhraseStart) || parseGX202411(rawReading, isPhraseStart);
  return parseGX202411(rawReading, isPhraseStart) || parseGHC(rawReading, isPhraseStart);
}

// -------------------- Prosodic Tone Planner (Gong Xun 2025) --------------------

interface ToneContour {
  start: number;
  mid: number;
  end: number;
  mark: string;
  isPeak: boolean;
  enclitic?: boolean;
}

function assignProsodicTones(syllables: ParsedSyllable[], footIndex: number, totalFeet: number): ToneContour[] {
  const n = syllables.length;
  const decl = totalFeet > 1 ? 1.0 - 0.07 * (footIndex / Math.max(1, totalFeet - 1)) : 1.0;

  if (n === 1) {
    const sy = syllables[0];
    if (sy.customToneContour) {
      const c = sy.customToneContour;
      return [{ start: c.start * decl, mid: c.mid * decl, end: c.end * decl, mark: c.mark, isPeak: true }];
    }
    if (sy.tone === 1) {
      return [{ start: 1.27 * decl, mid: 1.12 * decl, end: 0.85 * decl, mark: '˥˨', isPeak: true }];
    }
    return [{ start: 0.96 * decl, mid: 0.99 * decl, end: 1.04 * decl, mark: '˧˧˦', isPeak: true }];
  }

  const isEnclitic = syllables.map((sy, idx) => idx > 0 && Boolean(sy.enclitic));
  let peakIdx = -1;
  for (let i = 0; i < n; i++) {
    if (!isEnclitic[i] && syllables[i].tone === 1) { peakIdx = i; break; }
  }
  if (peakIdx === -1) {
    for (let i = n - 1; i >= 0; i--) {
      if (!isEnclitic[i]) { peakIdx = i; break; }
    }
    if (peakIdx === -1) peakIdx = n - 1;
  }

  let lastContentIdx = n - 1;
  while (lastContentIdx > 0 && isEnclitic[lastContentIdx]) lastContentIdx--;
  const peakIsFinalContent = peakIdx === lastContentIdx;

  return syllables.map((sy, i) => {
    if (isEnclitic[i]) {
      return { start: 0.86 * decl, mid: 0.84 * decl, end: 0.82 * decl, mark: '˨', isPeak: false, enclitic: true };
    }
    if (i === peakIdx) {
      if (peakIsFinalContent) {
        if (sy.tone === 1) return { start: 1.28 * decl, mid: 1.13 * decl, end: 0.85 * decl, mark: '˥˨', isPeak: true };
        return { start: 1.05 * decl, mid: 1.08 * decl, end: 1.12 * decl, mark: '˧˦', isPeak: true };
      }
      return { start: 1.24 * decl, mid: 1.25 * decl, end: 1.18 * decl, mark: '˥', isPeak: true };
    }
    if (i < peakIdx) {
      return { start: 0.93 * decl, mid: 0.94 * decl, end: 0.96 * decl, mark: '˧', isPeak: false };
    }
    const stepDown = Math.max(0.84, 0.96 - 0.04 * (i - peakIdx - 1));
    if (i === lastContentIdx && sy.tone === 1) {
      return { start: (stepDown + 0.03) * decl, mid: stepDown * decl, end: 0.83 * decl, mark: '˧˩', isPeak: false };
    }
    return { start: stepDown * decl, mid: (stepDown - 0.02) * decl, end: (stepDown - 0.04) * decl, mark: '˨', isPeak: false };
  });
}

// -------------------- Studio Vocal DSP Mastering Chain --------------------

interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function makeHighPassBiquad(sr: number, freq: number, q = 0.7071): BiquadCoeffs {
  const w0 = (2 * Math.PI * freq) / sr;
  const c = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: ((1 + c) / 2) / a0,
    b1: -(1 + c) / a0,
    b2: ((1 + c) / 2) / a0,
    a1: (-2 * c) / a0,
    a2: (1 - alpha) / a0,
  };
}

function makePeakingBiquad(sr: number, freq: number, gainDb: number, q: number): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * freq) / sr;
  const c = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha / A;
  return {
    b0: (1 + alpha * A) / a0,
    b1: (-2 * c) / a0,
    b2: (1 - alpha * A) / a0,
    a1: (-2 * c) / a0,
    a2: (1 - alpha / A) / a0,
  };
}

function makeHighShelfBiquad(sr: number, freq: number, gainDb: number, q = 0.7071): BiquadCoeffs {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * freq) / sr;
  const c = Math.cos(w0);
  const s = Math.sin(w0);
  const alpha = s / (2 * q);
  const twoSqrtAAlpha = 2 * Math.sqrt(A) * alpha;
  const a0 = (A + 1) - (A - 1) * c + twoSqrtAAlpha;
  return {
    b0: (A * ((A + 1) + (A - 1) * c + twoSqrtAAlpha)) / a0,
    b1: (-2 * A * ((A - 1) + (A + 1) * c)) / a0,
    b2: (A * ((A + 1) + (A - 1) * c - twoSqrtAAlpha)) / a0,
    a1: (2 * ((A - 1) - (A + 1) * c)) / a0,
    a2: ((A + 1) - (A - 1) * c - twoSqrtAAlpha) / a0,
  };
}

function applyBiquadInPlace(pcm: Float32Array, c: BiquadCoeffs) {
  let z1 = 0;
  let z2 = 0;
  const { b0, b1, b2, a1, a2 } = c;
  for (let i = 0; i < pcm.length; i++) {
    const x = pcm[i];
    const y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2;
    z2 = b2 * x - a2 * y;
    pcm[i] = y;
  }
}

/**
 * Pure-DSP vocal mastering chain for physical vocal-tract PCM:
 *  1) Sub-rumble & DC high-pass filter (removes glottal closure thumps)
 *  2) 4-band studio vocal EQ (chest warmth, tube-boxiness cut, articulation presence, FDTD de-buzz shelf)
 *  3) Close-mic early reflections (eliminates anechoic vacuum harshness without blurring consonants)
 *  4) Active-speech RMS loudness normalization + soft-knee peak limiter
 */
function masterVocalPCM(pcm: Float32Array, sr: number, voice: TangutVoiceGender): Float32Array {
  const isFemale = voice === 'female';
  const eqStages: BiquadCoeffs[] = [
    makeHighPassBiquad(sr, isFemale ? 108 : 72, 0.7071),
    makePeakingBiquad(sr, isFemale ? 250 : 175, 2.0, 0.85),
    makePeakingBiquad(sr, 920, -1.8, 1.35),
    makePeakingBiquad(sr, 2750, 1.6, 1.10),
    makeHighShelfBiquad(sr, 5000, -4.8, 0.7071),
  ];
  for (const stage of eqStages) {
    applyBiquadInPlace(pcm, stage);
  }

  // Close-mic early reflections (~9.4 to 33.8 ms, low-pass damped, 9% wet mix)
  const tapMs = [9.4, 14.7, 20.3, 25.9, 31.1, 36.8];
  const tapGains = [0.27, -0.22, 0.18, -0.15, 0.11, -0.08];
  const tapSamples = tapMs.map((ms) => Math.max(1, Math.round((ms * sr) / 1000)));
  const maxTap = tapSamples[tapSamples.length - 1];
  const out = new Float32Array(pcm.length + Math.round(sr * 0.045));
  const lpAlpha = Math.exp((-2 * Math.PI * 3400) / sr);
  let lpState = 0;
  const wetMix = 0.095;

  for (let i = 0; i < out.length; i++) {
    const dry = i < pcm.length ? pcm[i] : 0;
    let refl = 0;
    for (let t = 0; t < tapSamples.length; t++) {
      const idx = i - tapSamples[t];
      if (idx >= 0 && idx < pcm.length) {
        refl += pcm[idx] * tapGains[t];
      }
    }
    lpState = (1 - lpAlpha) * refl + lpAlpha * lpState;
    out[i] = dry + wetMix * lpState;
  }

  // Trim trailing tail if completely silent beyond maxTap
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }

  if (peak > 1e-5) {
    // Active-speech RMS (exclude silence below -36 dB relative to peak)
    const gate = peak * 0.016;
    let sumSq = 0;
    let activeCount = 0;
    for (let i = 0; i < out.length; i++) {
      const v = out[i];
      if (Math.abs(v) >= gate) {
        sumSq += v * v;
        activeCount++;
      }
    }
    const activeRms = Math.sqrt(sumSq / Math.max(1, activeCount));
    const targetRms = 0.175;
    let gain = activeRms > 1e-5 ? targetRms / activeRms : 0.84 / peak;
    gain = Math.max(0.55, Math.min(3.2, gain));
    // Soft-knee true-peak ceiling limiter (knee 0.78, ceiling 0.93)
    const knee = 0.78;
    const headroom = 0.15;
    for (let i = 0; i < out.length; i++) {
      const v = out[i] * gain;
      const a = Math.abs(v);
      if (a <= knee) {
        out[i] = v;
      } else {
        const over = (a - knee) / headroom;
        out[i] = Math.sign(v) * (knee + headroom * Math.tanh(over));
      }
    }
  }

  // Smooth raised-cosine fade-in (8 ms) & fade-out (14 ms)
  const fadeIn = Math.min(Math.floor(sr * 0.008), Math.floor(out.length / 4));
  const fadeOut = Math.min(Math.floor(sr * 0.014), Math.floor(out.length / 4));
  for (let i = 0; i < fadeIn; i++) {
    out[i] *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeIn));
  }
  for (let i = 0; i < fadeOut; i++) {
    out[out.length - 1 - i] *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeOut));
  }
  // Suppress unused variable lint if maxTap is referenced only for clarity
  void maxTap;
  return out;
}

// -------------------- Chimera WASM Runtime --------------------

const enc = new TextEncoder();
const dec = new TextDecoder();

function writeGesturesToMem(memBuf: ArrayBuffer, byteOffset: number, gestures: readonly ChimeraGesture[], maxCount: number): number {
  const n = Math.min(gestures.length, maxCount);
  const dv = new DataView(memBuf, byteOffset, n * GESTURE_RECORD);
  const bytes = new Uint8Array(memBuf, byteOffset, n * GESTURE_RECORD);
  for (let i = 0; i < n; i++) {
    const g = gestures[i];
    const o = i * GESTURE_RECORD;
    const head = [
      g.t0, g.t1, g.rampIn, g.rampOut, g.strength,
      g.speed ?? NaN, g.releaseHold ?? NaN, g.tag ?? NaN,
    ];
    for (let j = 0; j < 8; j++) dv.setFloat64(o + j * 8, head[j], true);
    for (let k = 0; k < CONTROL_KEYS.length; k++) dv.setFloat64(o + 64 + k * 8, NaN, true);
    if (g.targets) {
      for (const [key, val] of Object.entries(g.targets)) {
        const idx = KEY_INDEX[key];
        if (idx !== undefined && val !== undefined && !Number.isNaN(val)) {
          dv.setFloat64(o + 64 + idx * 8, val, true);
        }
      }
    }
    if (!g.label) {
      bytes[o + 240] = 255;
    } else {
      let b = enc.encode(g.label);
      if (b.length > 24) {
        let len = 24;
        while (len > 0 && (b[len] & 0xc0) === 0x80) len--;
        b = b.slice(0, len);
      }
      bytes[o + 240] = b.length;
      bytes.set(b, o + 241);
    }
  }
  return n;
}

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
      const res = await fetch('/wasm/chimera.wasm');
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
      const res = await fetch('/wasm/tangut_pron_map.json');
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

  private call<T>(e: ChimeraExports, fn: string, args: Record<string, unknown> = {}): T {
    const payload = enc.encode(JSON.stringify({ fn, ...args }));
    const ptr = e.chimera_alloc(payload.length);
    new Uint8Array(e.memory.buffer, ptr, payload.length).set(payload);
    const status = e.chimera_call(ptr, payload.length);
    e.chimera_free(ptr, payload.length);
    const out = dec.decode(new Uint8Array(e.memory.buffer, e.chimera_result_ptr(), e.chimera_result_len()));
    const parsed = JSON.parse(out);
    if (status !== 0) throw new Error(`Chimera ${fn}: ${parsed.error || out}`);
    return parsed as T;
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
        const plan = this.buildPlan(e, feet, voice, rate);
        const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
        const pcm = await this.renderPCM(e, plan, sr);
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

      src.onended = () => {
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
      };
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
          src.onended = () => {
            if (this.activeSource === src) this.activeSource = null;
            resolve();
          };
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

        const feet = this.resolveFeet(text, reading || '', pmap, system);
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

          const plan = this.buildPlan(e, feet, voice, rate);
          const sr = ctx.sampleRate >= 44100 ? ctx.sampleRate : TARGET_SR;
          const pcm = await this.renderPCM(e, plan, sr);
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

      src.onended = () => {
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
      };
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

  private resolveFeet(text: string, explicitReading: string, pmap: Map<string, CharPron>, system: TangutPhonSystem): ParsedSyllable[][] {
    const phrases = extractTangutUnits(text);
    const feet: ParsedSyllable[][] = [];
    if (phrases.length > 0) {
      if (phrases.length === 1 && phrases[0].length === 1 && explicitReading && system === 'gx202411') {
        const ch = phrases[0][0];
        const rec = pmap.get(ch);
        const parsed = parseReading((rec && rec.gx) || explicitReading, system, true);
        if (parsed) {
          parsed.char = ch;
          return [[parsed]];
        }
      }
      for (const phrase of phrases) {
        for (const chunk of chunkPhrase(phrase)) {
          const syls: ParsedSyllable[] = [];
          chunk.forEach((ch, idx) => {
            const rec = pmap.get(ch);
            const rawR = system === 'ghc'
              ? ((rec && rec.ghc) || (rec && rec.gx) || '')
              : ((rec && rec.gx) || (rec && rec.ghc) || '');
            if (!rawR) return;
            const parsed = parseReading(rawR, system, idx === 0);
            if (parsed) {
              parsed.char = ch;
              parsed.enclitic = idx > 0 && ENCLITIC_CHARS.has(ch);
              syls.push(parsed);
            }
          });
          if (syls.length) feet.push(syls);
        }
      }
      return feet;
    }

    const src = explicitReading || text;
    if (src) {
      const syls: ParsedSyllable[] = [];
      src.split(/[\s.·]+/).filter(Boolean).forEach((tok, idx) => {
        const parsed = parseReading(tok, system, idx === 0);
        if (parsed) syls.push(parsed);
      });
      if (syls.length) feet.push(syls);
    }
    return feet;
  }

  private buildPlan(e: ChimeraExports, feet: ParsedSyllable[][], voice: TangutVoiceGender, rate: number) {
    const isFemale = voice === 'female';
    const body = isFemale ? { female: 1, child: 0 } : { female: 0, child: 0 };
    const baseF0 = isFemale ? 212 : 122;
    const retroTtX = isFemale ? 5.71 : 5.64;
    const retroTtY = isFemale ? 8.90 : 8.63;
    const allGestures: ChimeraGesture[] = [];
    const ipaParts: string[] = [];
    let cursor = 0.0;

    for (let fIdx = 0; fIdx < feet.length; fIdx++) {
      const foot = feet[fIdx];
      if (!foot.length) continue;
      const isLastFoot = fIdx === feet.length - 1;

      const toneSpecs = assignProsodicTones(foot, fIdx, feet.length);
      const flatSegs: Array<Record<string, unknown>> = [];
      const segMeta: Array<{ sylIdx: number; seg: SegSpec }> = [];
      const footIpaTokens: string[] = [];

      foot.forEach((syl, sIdx) => {
        const ts = toneSpecs[sIdx];
        const isLastSylInFoot = sIdx === foot.length - 1;
        const nextSyl = !isLastSylInFoot ? foot[sIdx + 1] : null;
        const nextStartsWithVowel = Boolean(nextSyl && nextSyl.segments[0] && nextSyl.segments[0].role === 'nucleus');
        const enclScale = ts.enclitic ? 0.80 : 1.0;
        const finalLenScale = isLastSylInFoot && !ts.enclitic ? (isLastFoot ? 1.13 : 1.06) : 1.0;
        footIpaTokens.push(syl.ipaDisplay + ts.mark);

        syl.segments.forEach((seg, k) => {
          // Non-final tense syllables use laryngealized phonation rather than a hard breaking glottal stop,
          // unless followed directly by a bare vowel-initial syllable.
          if (seg.role === 'tense_stop' && !isLastSylInFoot && !nextStartsWithVowel) {
            return;
          }
          const isLastInFoot = isLastSylInFoot && k === syl.segments.length - 1;
          const cSeg: Record<string, unknown> = { ipa: seg.ipa };
          if (seg.dur) {
            const lenMul = seg.role === 'nucleus' ? enclScale * finalLenScale : enclScale;
            cSeg.dur = seg.dur * lenMul;
          }
          if (seg.aspirated !== undefined) cSeg.aspirated = seg.aspirated;
          if (seg.vot) cSeg.vot = seg.vot;
          if (seg.shortRamp) cSeg.shortRamp = true;
          if (seg.palatalized) cSeg.palatalized = true;
          if (seg.nasalized) cSeg.nasalized = true;
          if (seg.breathy) cSeg.breathy = true;
          if (seg.glide) cSeg.glide = seg.glide;
          if (seg.role === 'nucleus') cSeg.stress = ts.isPeak ? 1 : 0;
          if (isLastInFoot) cSeg.wordEnd = true;
          flatSegs.push(cSeg);
          segMeta.push({ sylIdx: sIdx, seg });
        });
      });

      ipaParts.push(footIpaTokens.join('.'));
      const plan = this.call<ChimeraPlan>(e, 'planUtterance', {
        segments: flatSegs,
        options: { body, t0: cursor, rate, f0: baseF0, intonation: 'flat' },
      });

      // Filter default pitch; soften intermediate foot exhales so multi-foot utterances breathe naturally
      const footGestures = plan.gestures.filter((g) => {
        if (g.label === 'pitch') return false;
        if (g.label === 'exhale' && !isLastFoot) return false;
        return true;
      });
      const sylSpans = foot.map(() => ({ t0: Infinity, t1: -Infinity, nucT0: Infinity, nucT1: -Infinity }));
      const pSegs = plan.segments || [];
      const count = Math.min(pSegs.length, segMeta.length);

      for (let i = 0; i < count; i++) {
        const ps = pSegs[i];
        const { sylIdx, seg } = segMeta[i];
        const sp = sylSpans[sylIdx];
        if (ps.t0 < sp.t0) sp.t0 = ps.t0;
        if (ps.t1 > sp.t1) sp.t1 = ps.t1;
        if (seg.role === 'nucleus' || seg.role === 'medial' || seg.role === 'coda') {
          if (ps.t0 < sp.nucT0) sp.nucT0 = ps.t0;
          if (ps.t1 > sp.nucT1) sp.nucT1 = ps.t1;
        }

        if (seg.uvularized || seg.pharyngeal || seg.centralize || seg.retro || seg.tense || seg.nasalCoda) {
          for (const g of footGestures) {
            if (Math.abs(g.t0 - ps.t0) < 0.03 && Math.abs(g.t1 - ps.t1) < 0.04 && g.targets) {
              if (seg.uvularized && g.targets.root !== undefined) {
                g.targets.root = Math.max(-0.92, (g.targets.root || 0) - (seg.pharyngeal ? 0.74 : 0.58));
                if (g.targets.tbX !== undefined) g.targets.tbX = Math.max(1.25, g.targets.tbX - 0.28);
                if (g.targets.larynx !== undefined) g.targets.larynx = Math.max(-0.95, g.targets.larynx - 0.14);
                g.targets.epilarynx = Math.min(0.6, (g.targets.epilarynx || 0) + 0.12);
              }
              if (seg.centralize && g.targets.tbX !== undefined) {
                g.targets.tbX = Math.min(3.8, g.targets.tbX + 0.42);
              }
              if (seg.retro && seg.role === 'nucleus') {
                g.targets.ttCurl = 0.82;
                if (g.targets.ttX === undefined) g.targets.ttX = retroTtX;
                if (g.targets.ttY === undefined) g.targets.ttY = retroTtY;
              }
            }
          }
          if (seg.nasalCoda) {
            footGestures.push({
              t0: Math.max(cursor, ps.t0 - 0.028),
              t1: ps.t1 + 0.01,
              rampIn: 0.032,
              rampOut: 0.030,
              strength: 12,
              targets: { velum: 0.76 },
              label: 'nasal_coda',
            });
          }
          if (seg.tense && seg.role === 'nucleus') {
            const isLastSylInFoot = sylIdx === foot.length - 1;
            const startFrac = isLastSylInFoot ? 0.42 : 0.34;
            footGestures.push({
              t0: ps.t0 + (ps.t1 - ps.t0) * startFrac,
              t1: ps.t1,
              rampIn: 0.026,
              rampOut: 0.022,
              strength: 4.5,
              targets: { closure: isLastSylInFoot ? 0.30 : 0.34, epilarynx: 0.36, larynx: 0.16 },
              label: 'tense',
            });
          }
        }
      }

      foot.forEach((syl, sIdx) => {
        const sp = sylSpans[sIdx];
        if (!Number.isFinite(sp.t0) || !Number.isFinite(sp.t1)) return;
        const v0 = Number.isFinite(sp.nucT0) ? sp.nucT0 : sp.t0;
        const v1 = Number.isFinite(sp.nucT1) ? sp.nucT1 : sp.t1;
        const dur = Math.max(0.05, v1 - v0);
        const ts = toneSpecs[sIdx];

        // Subtle consonant micro-prosody (voiceless onset lifts onset F0; voiced obstruent lowers it)
        const onsetMicro = syl.onsetVoicing === 'voiceless' ? 1.032 : (syl.onsetVoicing === 'voiced' ? 0.972 : 1.0);
        const tenseTail = syl.tense ? 0.965 : 1.0;

        const fStart = baseF0 * ts.start * onsetMicro;
        const fMid = baseF0 * ts.mid;
        const fEnd = baseF0 * ts.end * tenseTail;
        const tStart = Math.max(cursor, v0 - 0.022);
        const tB = v0 + dur * 0.35;
        const tC = v0 + dur * 0.68;
        const nextSp = sIdx + 1 < foot.length ? sylSpans[sIdx + 1] : null;
        const tEnd = nextSp && Number.isFinite(nextSp.nucT0)
          ? Math.max(v1 + 0.015, Math.min(v1 + 0.045, nextSp.nucT0))
          : v1 + 0.035;
        const ramp = Math.min(0.055, Math.max(0.024, dur * 0.36));

        footGestures.push(
          { t0: tStart, t1: tB + ramp * 0.45, rampIn: ramp * 0.85, rampOut: ramp, strength: 2.2, targets: { f0: fStart }, label: 'pitch' },
          { t0: tB, t1: tC + ramp * 0.45, rampIn: ramp, rampOut: ramp, strength: 2.4, targets: { f0: fMid }, label: 'pitch' },
          { t0: tC, t1: tEnd, rampIn: ramp, rampOut: Math.max(0.036, ramp), strength: 2.5, targets: { f0: fEnd }, label: 'pitch' }
        );
      });

      allGestures.push(...footGestures);
      cursor = plan.end + (!isLastFoot ? 0.115 : 0.0);
    }

    return { gestures: allGestures, end: cursor, ipa: `[${ipaParts.join('  ')}]`, body, baseF0, voice };
  }

  private async renderPCM(
    e: ChimeraExports,
    plan: { gestures: ChimeraGesture[]; end: number; body: { female: number; child: number }; baseF0: number; voice: TangutVoiceGender },
    sr: number
  ): Promise<Float32Array> {
    const h = e.engine_new(sr);
    try {
      e.engine_set_body(h, plan.body.female, plan.body.child);
      const isFemale = plan.voice === 'female';
      const vals = new Float64Array(e.memory.buffer, e.engine_values(h), 12);
      vals.fill(NaN);
      vals[0] = plan.baseF0;                   // f0 (Hz)
      vals[1] = isFemale ? 0.034 : 0.036;      // glide (s): crisp lexical tone tracking
      vals[2] = isFemale ? 7.2 : 7.5;          // pressure (cmH2O): warm, clear projection
      vals[3] = isFemale ? 0.22 : 0.17;        // breathiness: softer natural glottal open phase
      vals[4] = isFemale ? 0.40 : 0.44;        // tension: tames raw pressed buzz
      vals[5] = isFemale ? 0.0 : 0.035;        // fry: subtle male chest richness
      vals[6] = isFemale ? 0.075 : 0.085;      // roughness: natural cycle micro-perturbation
      vals[9] = isFemale ? 8.0 : 7.5;          // drift (cents): organic human pitch micro-drift
      vals[11] = isFemale ? 0.20 : 0.18;       // brightness: softens metallic FDTD edge
      e.engine_set_source(h);

      const lead = 0.025;
      const count = Math.min(plan.gestures.length, MAX_SCHEDULE);
      writeGesturesToMem(e.memory.buffer, e.engine_records(h), plan.gestures, count);
      e.engine_schedule(h, count, lead, 1);

      const totalSec = Math.min(28, plan.end + lead + 0.18);
      const totalFrames = Math.ceil(totalSec * sr);
      const pcm = new Float32Array(totalFrames);

      let offset = 0;
      let blocks = 0;
      while (offset < totalFrames) {
        const n = Math.min(MAX_RENDER, totalFrames - offset);
        const outPtr = e.engine_render(h, n);
        pcm.set(new Float32Array(e.memory.buffer, outPtr, n), offset);
        offset += n;
        blocks++;
        if (blocks % 6 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      return masterVocalPCM(pcm, sr, plan.voice);
    } finally {
      e.engine_free(h);
    }
  }
}

export const tangutSynth = new TangutSpeechEngine();
