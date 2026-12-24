/* ==========================================================================
   Vyutpatti — Tangut Articulatory Speech Synthesizer (Chimera WASM + GX202411/GHC)
   --------------------------------------------------------------------------
   Physical vocal-tract synthesis powered by CHIMERA (MIT License, Jameson Hodge)
   paired with a Tangut phonological front-end implementing:
     - Gong Xun's GX202411 reconstruction & teaching IPA (semakosa/tangut-pronunciation-db)
     - Gong Xun (2025) "Tone values of Tangut" (BCL 18.1): citation HL / M and
       polysyllabic "First-Ping-Highest" (首平最高) + enclitic lowering prosody
     - Gong Hwang-cherng (GHC) reconstruction mode
   Runs 100% locally in the browser via WebAssembly (0 Token, offline-capable).
   ========================================================================== */
(function (root) {
  'use strict';

  const LAYOUT_VERSION = 1;
  const GESTURE_RECORD = 272;
  const MAX_RENDER = 4096;
  const MAX_SCHEDULE = 4000;
  const TARGET_SR = 48000;
  const STORAGE_KEY = 'vyutpatti_tangut_synth_prefs_v1';

  const CONTROL_KEYS = [
    'jaw', 'tbX', 'tbY', 'ttX', 'ttY', 'ttCurl', 'root', 'lipAp', 'lipProt', 'lipWidth',
    'labiodental', 'velum', 'larynx', 'epilarynx', 'ventricular', 'lateral', 'dorsum',
    'abduction', 'closure', 'breath', 'f0', 'vibrato',
  ];
  const KEY_INDEX = Object.fromEntries(CONTROL_KEYS.map((k, i) => [k, i]));

  // Common Tangut verb-agreement & grammatical enclitics (lowered in non-initial position)
  const ENCLITIC_CHARS = new Set([
    '𗧓', // -ŋa̱² (1SG)
    '𘂆', // -tsə¹ (2DU/FOC)
    '𗋽', // -na² (2SG)
    '𘓐', // -ni² (1PL/2PL)
    '𗫂', // =tja¹ (TOP)
    '𗗙', // =vji¹ (AntiERG)
    '𗐱', // =dźi¹ (ERG/GEN)
    '𘕿', // =ġha̱² (LOC)
    '𗭪', // =si² (particle)
    '𗌭', // =qu̱¹ (conditional)
    '𘓺', // =rə² (particle)
    '𗡼', // =nji² (particle)
  ]);

  const DEFAULT_PREFS = {
    system: 'gx202411', // 'gx202411' | 'ghc'
    voice: 'male',      // 'male' | 'female'
    rate: 0.92,         // 0.72 | 0.92 | 1.08
  };

  function loadPrefs() {
    try {
      if (typeof localStorage === 'undefined') return { ...DEFAULT_PREFS };
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      return {
        system: parsed.system === 'ghc' ? 'ghc' : 'gx202411',
        voice: parsed.voice === 'female' ? 'female' : 'male',
        rate: [0.72, 0.92, 1.08].includes(Number(parsed.rate)) ? Number(parsed.rate) : 0.92,
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  function savePrefs(p) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch { /* ignore */ }
  }

  // -------------------- Unicode & Reading Utilities --------------------

  function isTangutChar(ch) {
    if (!ch) return false;
    const cp = ch.codePointAt(0);
    return (
      (cp >= 0x17000 && cp <= 0x187ff) ||
      (cp >= 0x18d00 && cp <= 0x18d7f)
    );
  }

  function extractTangutUnits(text) {
    // Split into prosodic phrases by punctuation/whitespace, keeping Tangut glyphs
    const phrases = [];
    let cur = [];
    for (const ch of String(text || '')) {
      if (isTangutChar(ch)) {
        cur.push(ch);
      } else if (/[\s，。、；：！？「」『』（）\(\)\[\]【】\.,;:!?\-—·\/|]/.test(ch)) {
        if (cur.length) {
          phrases.push(cur);
          cur = [];
        }
      }
    }
    if (cur.length) phrases.push(cur);
    return phrases;
  }

  // Chunk long unbroken clauses (>5 glyphs) into natural 2-4 syllable prosodic feet
  // matching Gong Xun (2025) "较长的复合名词可根据语义切分为多个韵律单元"
  function chunkPhrase(chars) {
    if (chars.length <= 5) return [chars];
    const chunks = [];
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
      // Prefer keeping a trailing enclitic attached to its host group
      let step = 3;
      if (i + 3 < chars.length && ENCLITIC_CHARS.has(chars[i + 3]) && rem !== 6) {
        step = 4;
      } else if (rem === 6) {
        step = 3;
      }
      chunks.push(chars.slice(i, i + step));
      i += step;
    }
    return chunks;
  }

  // -------------------- GX202411 Phonological Parser --------------------

  const GX_REGEX =
    /^(?:(m|n|ŋ)(?=[pbtdkgqfvsznmŋlrwyh]|ts|dz))?(ts\u0301h|ts\u0323h|tsh|ts\u0301|ts\u0323|dz\u0301|dz\u0323|ts|dz|ph|th|kh|qh|g\u0307h|gh|lh|ll|vw|s\u0301|s\u0323|z\u0301|z\u0323|g\u0307|n\u0323|[pbtdfvkmngqszlrhywŋ])?(w)?(y)?(a)?(uo|uə|[aeiouə])(\u0331)?$/;

  const GX_INITIAL_TABLE = {
    'ts\u0301h': { ipa: 'tɕ', disp: 'tɕʰ', aspirated: true, vot: 0.064 },
    'ts\u0323h': { ipa: 'tʂ', disp: 'tʂʰ', aspirated: true, vot: 0.064 },
    'tsh':       { ipa: 'ts', disp: 'tsʰ', aspirated: true, vot: 0.064 },
    'ts\u0301':  { ipa: 'tɕ', disp: 'tɕ',  aspirated: false },
    'ts\u0323':  { ipa: 'tʂ', disp: 'tʂ',  aspirated: false },
    'dz\u0301':  { ipa: 'dʑ', disp: 'dʑ' },
    'dz\u0323':  { ipa: 'dʐ', disp: 'dʐ' },
    'ts':        { ipa: 'ts', disp: 'ts',  aspirated: false },
    'dz':        { ipa: 'dz', disp: 'dz' },
    'ph':        { ipa: 'p',  disp: 'pʰ',  aspirated: true, vot: 0.062 },
    'th':        { ipa: 't',  disp: 'tʰ',  aspirated: true, vot: 0.062 },
    'kh':        { ipa: 'k',  disp: 'kʰ',  aspirated: true, vot: 0.066 },
    'qh':        { ipa: 'q',  disp: 'qʰ',  aspirated: true, vot: 0.070 },
    'g\u0307h':  { ipa: 'ʁ',  disp: 'ʁ' },
    'gh':        { ipa: 'ɣ',  disp: 'ɣ' },
    'lh':        { ipa: 'ɬ',  disp: 'ɬ' },
    'll':        { ipa: 'ɮ',  disp: 'ɮ' },
    'vw':        { ipa: 'ʋ',  disp: 'β̞ʷ', extraGlide: 'w' },
    's\u0301':   { ipa: 'ɕ',  disp: 'ɕ' },
    's\u0323':   { ipa: 'ʂ',  disp: 'ʂ' },
    'z\u0301':   { ipa: 'ʑ',  disp: 'ʑ' },
    'z\u0323':   { ipa: 'ʐ',  disp: 'ʐ' },
    'g\u0307':   { ipa: 'ɢ',  disp: 'ɢ' },
    'n\u0323':   { ipa: 'ɳ',  disp: 'ɳ' },
    'p':         { ipa: 'p',  disp: 'p',   aspirated: false },
    'b':         { ipa: 'b',  disp: 'b' },
    't':         { ipa: 't',  disp: 't',   aspirated: false },
    'd':         { ipa: 'd',  disp: 'd' },
    'k':         { ipa: 'k',  disp: 'k',   aspirated: false },
    'g':         { ipa: 'g',  disp: 'ɡ' },
    'q':         { ipa: 'q',  disp: 'q',   aspirated: false },
    'f':         { ipa: 'f',  disp: 'f' },
    'v':         { ipa: 'ʋ',  disp: 'ʋ' },
    'm':         { ipa: 'm',  disp: 'm' },
    'n':         { ipa: 'n',  disp: 'n' },
    'ŋ':         { ipa: 'ɴ',  disp: 'ɴ' },
    's':         { ipa: 's',  disp: 's' },
    'z':         { ipa: 'z',  disp: 'z' },
    'l':         { ipa: 'l',  disp: 'l' },
    'r':         { ipa: 'ɻ',  disp: 'ɻ' },
    'h':         { ipa: 'h',  disp: 'h' },
    'y':         { ipa: 'j',  disp: 'j' },
    'w':         { ipa: 'w',  disp: 'ɦw', breathy: true },
  };

  const VOICELESS_OBSTRUENT_IPA = new Set([
    'p', 't', 'k', 'q', 'ts', 'tɕ', 'tʂ', 'f', 's', 'ɕ', 'ʂ', 'x', 'h', 'ɬ',
  ]);
  const VOICED_OBSTRUENT_IPA = new Set([
    'b', 'd', 'g', 'ɢ', 'dz', 'dʑ', 'dʐ', 'v', 'z', 'ʑ', 'ʐ', 'ɣ', 'ʁ', 'ɮ', 'ɦ',
  ]);

  function classifyOnsetVoicing(ipa) {
    if (!ipa) return 'sonorant';
    if (VOICELESS_OBSTRUENT_IPA.has(ipa)) return 'voiceless';
    if (VOICED_OBSTRUENT_IPA.has(ipa)) return 'voiced';
    return 'sonorant';
  }

  function parseGX202411(rawReading, isPhraseStart) {
    let s = String(rawReading || '').normalize('NFD').trim();
    if (!s) return null;
    // Strip parentheses or alternative readings separated by / or ,
    s = s.replace(/[()\[\]]/g, '').split(/[\/,;，]/)[0].trim();
    if (!s) return null;

    let tone = 2;
    let toneKnown = true;
    if (s.endsWith('¹') || s.endsWith('1')) { tone = 1; s = s.slice(0, -1); }
    else if (s.endsWith('²') || s.endsWith('2')) { tone = 2; s = s.slice(0, -1); }
    else if (s.endsWith('?')) { tone = 2; toneKnown = false; s = s.slice(0, -1); }

    let retro = false;
    if (s.endsWith('r') && s.length > 1) {
      retro = true;
      s = s.slice(0, -1);
      // Circumfix r-...-r: drop leading r if followed by another consonant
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

    const segs = [];
    let disp = '';

    // 1. Prenasalized prefix or geminate nasal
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

    // 2. Initial consonant
    let onsetVoicing = 'sonorant';
    if (initKey) {
      const def = GX_INITIAL_TABLE[initKey];
      if (def) {
        let ipa = def.ipa;
        if (ipa === 'l' && uvularized) ipa = 'ɫ';
        onsetVoicing = classifyOnsetVoicing(ipa);
        const seg = { ipa, role: 'initial' };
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
      // Zero initial at phrase onset: gentle glottal onset [ʔ]
      segs.push({ ipa: 'ʔ', dur: 0.026, shortRamp: true, role: 'initial' });
      disp += 'ʔ';
    }

    // 3. Medials (-w-, -y-, Grade-II -a- ʕayn medial)
    if (medW) {
      segs.push({ ipa: 'w', dur: 0.048, glide: 0.038, role: 'medial' });
      disp += 'w';
    }
    if (medY) {
      segs.push({ ipa: 'j', dur: initKey ? 0.038 : 0.046, glide: 0.034, role: 'medial' });
      disp += 'j';
    }
    if (medA) {
      // Grade-II ʕayn medial: short pharyngealized on-glide [a̯ˤ / ɜ̯ˤ]
      const onIpa = (vowelKey === 'i' || vowelKey === 'u' || vowelKey === 'ə') ? 'ə' : 'ɐ';
      segs.push({
        ipa: onIpa,
        dur: 0.046,
        glide: 0.042,
        role: 'medial',
        uvularized: true,
        pharyngeal: true,
      });
      disp += (vowelKey === 'i' || vowelKey === 'u' || vowelKey === 'ə') ? 'ɜ̯ˤ' : 'a̯ˤ';
    }

    // 4. Main Vowel Nucleus (with plain Grade III vs uvularized Grade I/II distinction)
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
      // For GX -i̱w / -ai̱w, Gong Xun notes [əʶɰ]
      if (velarCoda && vowelKey === 'i' && uvularized) {
        vIpa = 'ə';
        vDisp = 'əʶ';
      }
      const vSeg = {
        ipa: vIpa,
        dur: baseVowelDur,
        role: 'nucleus',
        uvularized,
        centralize,
        retro,
        tense,
        nasalized: nasalCoda ? true : undefined,
      };
      segs.push(vSeg);
      disp += vDisp;
    }

    if (retro) disp += '˞';

    // 5. Codas (-w = [-ɰ], -ṃ = [-w̃]) & Tense Glottal Release (-h)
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
      // Subtle retroflex resonant off-glide reinforcing true apical rhotic vowel quality
      segs.push({ ipa: 'ɻ', dur: 0.030, shortRamp: true, role: 'coda', retro: true });
    }
    if (tense) {
      segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' });
      disp += 'ˀ';
    }

    return {
      system: 'gx202411',
      raw: rawReading,
      tone,
      toneKnown,
      tense,
      retro,
      uvularized,
      onsetVoicing,
      ipaDisplay: disp,
      segments: segs,
    };
  }

  // -------------------- GHC (Gong Hwang-cherng) Phonological Parser --------------------

  const GHC_REGEX =
    /^(ts\u0301h|tsh|ts\u0301|dz\u0301|ts|dz|ph|th|kh|qh|lh|s\u0301|z\u0301|n\u0323|[pbtdfvkmngqszlrhywŋxɣ\u02d1])?(j)?(i)?(w)?(i)?([aeiouɨə][\u0303\u0323\u0331\u02d1]*)+$/;

  const GHC_INITIAL_TABLE = {
    'ts\u0301h': { ipa: 'tɕ', disp: 'tɕʰ', aspirated: true, vot: 0.064 },
    'tsh':       { ipa: 'ts', disp: 'tsʰ', aspirated: true, vot: 0.064 },
    'ts\u0301':  { ipa: 'tɕ', disp: 'tɕ',  aspirated: false },
    'dz\u0301':  { ipa: 'dʑ', disp: 'dʑ' },
    'ts':        { ipa: 'ts', disp: 'ts',  aspirated: false },
    'dz':        { ipa: 'dz', disp: 'dz' },
    'ph':        { ipa: 'p',  disp: 'pʰ',  aspirated: true, vot: 0.062 },
    'th':        { ipa: 't',  disp: 'tʰ',  aspirated: true, vot: 0.062 },
    'kh':        { ipa: 'k',  disp: 'kʰ',  aspirated: true, vot: 0.066 },
    'qh':        { ipa: 'q',  disp: 'qʰ',  aspirated: true, vot: 0.068 },
    'lh':        { ipa: 'ɬ',  disp: 'ɬ' },
    's\u0301':   { ipa: 'ɕ',  disp: 'ɕ' },
    'z\u0301':   { ipa: 'ʑ',  disp: 'ʑ' },
    'n\u0323':   { ipa: 'ɳ',  disp: 'ɳ' },
    '\u02d1':    { ipa: 'ʔ',  disp: 'ʔ',   dur: 0.034 },
    'p': { ipa: 'p', disp: 'p', aspirated: false },
    'b': { ipa: 'b', disp: 'b' },
    't': { ipa: 't', disp: 't', aspirated: false },
    'd': { ipa: 'd', disp: 'd' },
    'k': { ipa: 'k', disp: 'k', aspirated: false },
    'g': { ipa: 'g', disp: 'ɡ' },
    'q': { ipa: 'q', disp: 'q', aspirated: false },
    'f': { ipa: 'f', disp: 'f' },
    'v': { ipa: 'v', disp: 'v' },
    'm': { ipa: 'm', disp: 'm' },
    'n': { ipa: 'n', disp: 'n' },
    'ŋ': { ipa: 'ŋ', disp: 'ŋ' },
    's': { ipa: 's', disp: 's' },
    'z': { ipa: 'z', disp: 'z' },
    'l': { ipa: 'l', disp: 'l' },
    'r': { ipa: 'ɻ', disp: 'r' },
    'h': { ipa: 'h', disp: 'h' },
    'x': { ipa: 'x', disp: 'x' },
    'ɣ': { ipa: 'ɣ', disp: 'ɣ' },
    'j': { ipa: 'j', disp: 'j' },
    'y': { ipa: 'j', disp: 'j' },
    'w': { ipa: 'w', disp: 'w' },
  };

  function parseGHC(rawReading, isPhraseStart) {
    let s = String(rawReading || '').normalize('NFD').trim();
    if (!s) return null;
    s = s.replace(/[()\[\]]/g, '').split(/[\/,;，]/)[0].trim();
    if (!s) return null;

    let tone = 2;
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

    // Extract vowel cluster from the remainder after initial & medials
    const prefixLen = (initKey || '').length + (medJ || '').length + (medI1 || '').length + (medW || '').length + (medI2 || '').length;
    const vowelPart = s.slice(prefixLen);

    const tense = vowelPart.includes('\u0323');
    const nasalized = vowelPart.includes('\u0303') || nasalCoda;
    const longV = vowelPart.includes('\u02d1') || vowelPart.includes('\u0331') || /([aeiouɨə])\1/.test(vowelPart.replace(/[\u0303\u0323\u0331\u02d1]/g, ''));
    const bareVowels = vowelPart.replace(/[\u0303\u0323\u0331\u02d1]/g, '');

    const segs = [];
    let disp = '';

    let onsetVoicing = 'sonorant';
    if (initKey) {
      const def = GHC_INITIAL_TABLE[initKey];
      if (def) {
        onsetVoicing = classifyOnsetVoicing(def.ipa);
        const seg = { ipa: def.ipa, role: 'initial' };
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

    // Deduplicate doubled vowel (length is already captured by longV)
    const uniqueV = [];
    for (const ch of bareVowels) {
      if (!uniqueV.length || uniqueV[uniqueV.length - 1] !== ch) uniqueV.push(ch);
    }
    const baseDur = (tense ? 0.145 : 0.18) * (longV ? 1.32 : 1.0);
    uniqueV.forEach((v, idx) => {
      const vIpa = v === 'a' ? 'a' : v;
      segs.push({
        ipa: vIpa,
        dur: uniqueV.length > 1 ? baseDur * (idx === 0 ? 0.55 : 0.55) : baseDur,
        glide: idx > 0 ? 0.05 : undefined,
        role: 'nucleus',
        nasalized: nasalized ? true : undefined,
        retro,
        tense,
      });
      disp += vIpa + (nasalized ? '\u0303' : '');
    });
    if (longV) disp += 'ː';
    if (retro) disp += '˞';

    if (coda === 'j') {
      segs.push({ ipa: 'j', dur: 0.050, role: 'coda', retro });
      disp += 'j';
    } else if (coda === 'w') {
      segs.push({ ipa: 'w', dur: 0.055, role: 'coda', retro });
      disp += 'w';
    }
    if (retro) {
      segs.push({ ipa: 'ɻ', dur: 0.030, shortRamp: true, role: 'coda', retro: true });
    }
    if (tense) {
      segs.push({ ipa: 'ʔ', dur: 0.025, shortRamp: true, role: 'tense_stop' });
      disp += 'ˀ';
    }

    return {
      system: 'ghc',
      raw: rawReading,
      tone,
      toneKnown,
      tense,
      retro,
      uvularized: false,
      onsetVoicing,
      ipaDisplay: disp,
      segments: segs,
    };
  }

  function parseReading(rawReading, system, isPhraseStart) {
    if (system === 'ghc') {
      return parseGHC(rawReading, isPhraseStart) || parseGX202411(rawReading, isPhraseStart);
    }
    return parseGX202411(rawReading, isPhraseStart) || parseGHC(rawReading, isPhraseStart);
  }

  // -------------------- Prosodic Tone Planner (Gong Xun 2025) --------------------

  /**
   * Compute F0 tone targets (startMult, midMult, endMult, toneMark) for each syllable
   * in a prosodic foot according to Gong Xun (2025) "Tone values of Tangut":
   *  - Monosyllable:
   *      Tone 1 (平): High-Falling HL [˥˨]
   *      Tone 2 (上): Mid-Level slightly rising M [˧˧˦]
   *  - Polysyllable ("首平最高"):
   *      Exclude trailing/medial enclitics -> find leftmost Tone 1 as peak;
   *      if all Tone 2 -> rightmost non-enclitic syllable is peak.
   *      Final peak keeps citation contour (HL or M); non-final peak is high H
   *      with lowered neighbours (and subtle H.ML declination on final T1).
   */
  function assignProsodicTones(syllables, footIndex, totalFeet) {
    const n = syllables.length;
    // Gentle clause-level declination across multiple prosodic feet (max ~8%)
    const decl = totalFeet > 1 ? 1.0 - 0.07 * (footIndex / Math.max(1, totalFeet - 1)) : 1.0;

    if (n === 1) {
      const sy = syllables[0];
      if (sy.tone === 1) {
        return [{ start: 1.27 * decl, mid: 1.12 * decl, end: 0.85 * decl, mark: '˥˨', isPeak: true }];
      }
      return [{ start: 0.96 * decl, mid: 0.99 * decl, end: 1.04 * decl, mark: '˧˧˦', isPeak: true }];
    }

    // Mark enclitics (only non-initial syllables can be enclitic)
    const isEnclitic = syllables.map((sy, idx) => idx > 0 && Boolean(sy.enclitic));
    let peakIdx = -1;
    for (let i = 0; i < n; i++) {
      if (!isEnclitic[i] && syllables[i].tone === 1) {
        peakIdx = i;
        break;
      }
    }
    if (peakIdx === -1) {
      // All Tone 2 -> rightmost non-enclitic syllable is peak
      for (let i = n - 1; i >= 0; i--) {
        if (!isEnclitic[i]) { peakIdx = i; break; }
      }
      if (peakIdx === -1) peakIdx = n - 1;
    }

    // Check if peak is the final non-enclitic syllable
    let lastContentIdx = n - 1;
    while (lastContentIdx > 0 && isEnclitic[lastContentIdx]) lastContentIdx--;
    const peakIsFinalContent = peakIdx === lastContentIdx;

    return syllables.map((sy, i) => {
      if (isEnclitic[i]) {
        return { start: 0.86 * decl, mid: 0.84 * decl, end: 0.82 * decl, mark: '˨', isPeak: false, enclitic: true };
      }
      if (i === peakIdx) {
        if (peakIsFinalContent) {
          if (sy.tone === 1) {
            return { start: 1.28 * decl, mid: 1.13 * decl, end: 0.85 * decl, mark: '˥˨', isPeak: true };
          }
          return { start: 1.05 * decl, mid: 1.08 * decl, end: 1.12 * decl, mark: '˧˦', isPeak: true };
        }
        // Non-final Tone 1 peak: high plateau H [˥]
        return { start: 1.24 * decl, mid: 1.25 * decl, end: 1.18 * decl, mark: '˥', isPeak: true };
      }
      if (i < peakIdx) {
        // Pre-peak syllable (always Tone 2): mid-low leading up to peak
        return { start: 0.93 * decl, mid: 0.94 * decl, end: 0.96 * decl, mark: '˧', isPeak: false };
      }
      // Post-peak syllable: lowered; final Tone 1 retains mild ML fall (Gong Xun H.ML)
      const stepDown = Math.max(0.84, 0.96 - 0.04 * (i - peakIdx - 1));
      if (i === lastContentIdx && sy.tone === 1) {
        return { start: (stepDown + 0.03) * decl, mid: stepDown * decl, end: 0.83 * decl, mark: '˧˩', isPeak: false };
      }
      return { start: stepDown * decl, mid: (stepDown - 0.02) * decl, end: (stepDown - 0.04) * decl, mark: '˨', isPeak: false };
    });
  }

  // -------------------- Chimera WASM Runtime & Binary Codec --------------------

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function utf8Bytes(s) {
    return enc.encode(s);
  }

  function writeGesturesToMem(memBuf, byteOffset, gestures, maxCount) {
    const n = Math.min(gestures.length, maxCount);
    const dv = new DataView(memBuf, byteOffset, n * GESTURE_RECORD);
    const bytes = new Uint8Array(memBuf, byteOffset, n * GESTURE_RECORD);
    for (let i = 0; i < n; i++) {
      const g = gestures[i];
      const o = i * GESTURE_RECORD;
      const head = [
        g.t0, g.t1, g.rampIn, g.rampOut, g.strength,
        g.speed != null ? g.speed : NaN,
        g.releaseHold != null ? g.releaseHold : NaN,
        g.tag != null ? g.tag : NaN,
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
        let b = utf8Bytes(g.label);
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

  let wasmPromise = null;
  let wasmExports = null;

  async function ensureWasm(wasmUrlOrBytes) {
    if (wasmExports) return wasmExports;
    if (wasmPromise) return wasmPromise;
    wasmPromise = (async () => {
      let bytes;
      if (wasmUrlOrBytes && typeof wasmUrlOrBytes !== 'string') {
        bytes = wasmUrlOrBytes;
      } else {
        const url = wasmUrlOrBytes || 'wasm/chimera.wasm';
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Failed to load Chimera WASM (${url}): HTTP ${res.status}`);
        bytes = await res.arrayBuffer();
      }
      const mod = await WebAssembly.compile(bytes);
      const inst = await WebAssembly.instantiate(mod, {});
      wasmExports = inst.exports;
      return wasmExports;
    })();
    wasmPromise.catch(() => { wasmPromise = null; });
    return wasmPromise;
  }

  function chimeraCall(e, fn, args) {
    const payload = enc.encode(JSON.stringify({ fn, ...(args || {}) }));
    const ptr = e.chimera_alloc(payload.length);
    new Uint8Array(e.memory.buffer, ptr, payload.length).set(payload);
    const status = e.chimera_call(ptr, payload.length);
    e.chimera_free(ptr, payload.length);
    const outPtr = e.chimera_result_ptr();
    const outLen = e.chimera_result_len();
    const text = dec.decode(new Uint8Array(e.memory.buffer, outPtr, outLen));
    const parsed = JSON.parse(text);
    if (status !== 0) throw new Error(`Chimera ${fn}: ${parsed.error || text}`);
    return parsed;
  }

  // -------------------- Studio Vocal DSP Mastering Chain --------------------

  function makeHighPassBiquad(sr, freq, q) {
    const Q = q || 0.7071;
    const w0 = (2 * Math.PI * freq) / sr;
    const c = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Q);
    const a0 = 1 + alpha;
    return {
      b0: ((1 + c) / 2) / a0,
      b1: -(1 + c) / a0,
      b2: ((1 + c) / 2) / a0,
      a1: (-2 * c) / a0,
      a2: (1 - alpha) / a0,
    };
  }

  function makePeakingBiquad(sr, freq, gainDb, q) {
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

  function makeHighShelfBiquad(sr, freq, gainDb, q) {
    const Q = q || 0.7071;
    const A = Math.pow(10, gainDb / 40);
    const w0 = (2 * Math.PI * freq) / sr;
    const c = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Q);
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

  function applyBiquadInPlace(pcm, c) {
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

  function masterVocalPCM(pcm, sr, voice) {
    const isFemale = voice === 'female';
    const eqStages = [
      makeHighPassBiquad(sr, isFemale ? 108 : 72, 0.7071),
      makePeakingBiquad(sr, isFemale ? 250 : 175, 2.0, 0.85),
      makePeakingBiquad(sr, 920, -1.8, 1.35),
      makePeakingBiquad(sr, 2750, 1.6, 1.10),
      makeHighShelfBiquad(sr, 5000, -4.8, 0.7071),
    ];
    for (const stage of eqStages) {
      applyBiquadInPlace(pcm, stage);
    }

    // Close-mic early reflections (~9.4 to 36.8 ms, low-pass damped, 9.5% wet mix)
    const tapMs = [9.4, 14.7, 20.3, 25.9, 31.1, 36.8];
    const tapGains = [0.27, -0.22, 0.18, -0.15, 0.11, -0.08];
    const tapSamples = tapMs.map((ms) => Math.max(1, Math.round((ms * sr) / 1000)));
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

    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }

    if (peak > 1e-5) {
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

    const fadeIn = Math.min(Math.floor(sr * 0.008), Math.floor(out.length / 4));
    const fadeOut = Math.min(Math.floor(sr * 0.014), Math.floor(out.length / 4));
    for (let i = 0; i < fadeIn; i++) {
      out[i] *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeIn));
    }
    for (let i = 0; i < fadeOut; i++) {
      out[out.length - 1 - i] *= 0.5 * (1 - Math.cos((Math.PI * i) / fadeOut));
    }
    return out;
  }

  // -------------------- Tangut Utterance → Sculpted Chimera Plan --------------------

  /**
   * Build a sculpted Chimera gesture plan from an array of prosodic feet.
   * Each foot is an array of parsed syllable objects (+ optional `enclitic` flag).
   */
  function buildTangutPlan(e, feet, options) {
    const voice = options.voice === 'female' ? 'female' : 'male';
    const isFemale = voice === 'female';
    const body = isFemale ? { female: 1, child: 0 } : { female: 0, child: 0 };
    const baseF0 = isFemale ? 212 : 122;
    const retroTtX = isFemale ? 5.71 : 5.64;
    const retroTtY = isFemale ? 8.90 : 8.63;
    const rate = options.rate || 0.92;

    const allGestures = [];
    const ipaParts = [];
    let cursor = 0.0;

    for (let fIdx = 0; fIdx < feet.length; fIdx++) {
      const foot = feet[fIdx];
      if (!foot.length) continue;
      const isLastFoot = fIdx === feet.length - 1;

      const toneSpecs = assignProsodicTones(foot, fIdx, feet.length);
      const flatSegs = [];
      const segMeta = []; // parallel to flatSegs: { sylIdx, seg }
      const footIpaTokens = [];

      foot.forEach((syl, sIdx) => {
        const ts = toneSpecs[sIdx];
        const isLastSylInFoot = sIdx === foot.length - 1;
        const nextSyl = !isLastSylInFoot ? foot[sIdx + 1] : null;
        const nextStartsWithVowel = Boolean(nextSyl && nextSyl.segments[0] && nextSyl.segments[0].role === 'nucleus');
        const enclScale = ts.enclitic ? 0.80 : 1.0;
        const finalLenScale = isLastSylInFoot && !ts.enclitic ? (isLastFoot ? 1.13 : 1.06) : 1.0;
        footIpaTokens.push(syl.ipaDisplay + ts.mark);

        syl.segments.forEach((seg, k) => {
          if (seg.role === 'tense_stop' && !isLastSylInFoot && !nextStartsWithVowel) {
            return;
          }
          const isLastInSyl = k === syl.segments.length - 1;
          const isLastInFoot = isLastSylInFoot && isLastInSyl;
          const chimeraSeg = { ipa: seg.ipa };
          if (seg.dur) {
            const lenMul = seg.role === 'nucleus' ? enclScale * finalLenScale : enclScale;
            chimeraSeg.dur = seg.dur * lenMul;
          }
          if (seg.aspirated !== undefined) chimeraSeg.aspirated = seg.aspirated;
          if (seg.vot) chimeraSeg.vot = seg.vot;
          if (seg.shortRamp) chimeraSeg.shortRamp = true;
          if (seg.palatalized) chimeraSeg.palatalized = true;
          if (seg.nasalized) chimeraSeg.nasalized = true;
          if (seg.breathy) chimeraSeg.breathy = true;
          if (seg.glide) chimeraSeg.glide = seg.glide;
          if (seg.role === 'nucleus') {
            chimeraSeg.stress = ts.isPeak ? 1 : 0;
          }
          if (isLastInFoot) chimeraSeg.wordEnd = true;

          flatSegs.push(chimeraSeg);
          segMeta.push({ sylIdx: sIdx, seg });
        });
      });

      ipaParts.push(footIpaTokens.join('.'));

      const plan = chimeraCall(e, 'planUtterance', {
        segments: flatSegs,
        options: {
          body,
          t0: cursor,
          rate,
          f0: baseF0,
          intonation: 'flat',
        },
      });

      // Keep non-pitch gestures; soften intermediate foot exhales so multi-foot utterances breathe naturally
      const footGestures = plan.gestures.filter((g) => {
        if (g.label === 'pitch') return false;
        if (g.label === 'exhale' && !isLastFoot) return false;
        return true;
      });

      // Map planned segment times back to each syllable's voiced span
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

        // Sculpt vowel/glide gestures in place for Tangut-specific contrasts:
        // (1) Uvularization / RTR (`root` retraction + tongue-body backing + larynx lowering + epilarynx)
        // (2) Centralization for plain Grade-III o/u ([ɵ]/[ʉ])
        // (3) Body-calibrated apical retroflexion (`ttCurl`, `ttX`, `ttY`) for r-...-r
        // (4) Tense vowel laryngealization (`epilarynx` / `closure` / `larynx`) for -h / underdot
        // (5) Nasal glide coda (`velum`) for GX -ṃ [-w̃]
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

      // Generate smooth multi-point F0 contour gestures per syllable (Gong Xun 2025) with consonant micro-prosody
      foot.forEach((syl, sIdx) => {
        const sp = sylSpans[sIdx];
        if (!Number.isFinite(sp.t0) || !Number.isFinite(sp.t1)) return;
        const v0 = Number.isFinite(sp.nucT0) ? sp.nucT0 : sp.t0;
        const v1 = Number.isFinite(sp.nucT1) ? sp.nucT1 : sp.t1;
        const dur = Math.max(0.05, v1 - v0);
        const ts = toneSpecs[sIdx];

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

    return {
      gestures: allGestures,
      end: cursor,
      ipa: '[' + ipaParts.join('  ') + ']',
      body,
      baseF0,
      voice,
    };
  }

  // -------------------- Waveform Rendering & Post-Processing --------------------

  async function renderGesturesToPCM(e, plan, sampleRate, yieldControl) {
    const sr = sampleRate || TARGET_SR;
    const h = e.engine_new(sr);
    try {
      e.engine_set_body(h, plan.body.female, plan.body.child);
      const isFemale = plan.voice === 'female';
      const valsPtr = e.engine_values(h);
      const vals = new Float64Array(e.memory.buffer, valsPtr, 12);
      vals.fill(NaN);
      vals[0] = plan.baseF0;                   // f0 (Hz)
      vals[1] = isFemale ? 0.034 : 0.036;      // glide (s)
      vals[2] = isFemale ? 7.2 : 7.5;          // pressure (cmH2O)
      vals[3] = isFemale ? 0.22 : 0.17;        // breathiness
      vals[4] = isFemale ? 0.40 : 0.44;        // tension
      vals[5] = isFemale ? 0.0 : 0.035;        // fry
      vals[6] = isFemale ? 0.075 : 0.085;      // roughness
      vals[9] = isFemale ? 8.0 : 7.5;          // drift (cents)
      vals[11] = isFemale ? 0.20 : 0.18;       // brightness
      e.engine_set_source(h);

      const lead = 0.025;
      // Schedule in batches if > MAX_SCHEDULE (rare, only very long sentences)
      const count = Math.min(plan.gestures.length, MAX_SCHEDULE);
      const recPtr = e.engine_records(h);
      writeGesturesToMem(e.memory.buffer, recPtr, plan.gestures, count);
      e.engine_schedule(h, count, lead, 1);

      const totalSec = Math.min(28, plan.end + lead + 0.18);
      const totalFrames = Math.ceil(totalSec * sr);
      const pcm = new Float32Array(totalFrames);

      let offset = 0;
      let blocks = 0;
      while (offset < totalFrames) {
        const n = Math.min(MAX_RENDER, totalFrames - offset);
        const outPtr = e.engine_render(h, n);
        // Re-create view every iteration in case WASM memory grew
        const chunk = new Float32Array(e.memory.buffer, outPtr, n);
        pcm.set(chunk, offset);
        offset += n;
        blocks++;
        if (yieldControl && blocks % 6 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      const mastered = masterVocalPCM(pcm, sr, plan.voice || 'male');
      return { pcm: mastered, sampleRate: sr };
    } finally {
      e.engine_free(h);
    }
  }

  // -------------------- Text → Reading Resolution --------------------

  function resolveTextToFeet(input, lookupChar, system) {
    // `input` can be:
    //  - { text: '𗯨𗖻', reading?: 'rur¹puh¹' }
    //  - plain string containing Tangut characters (or explicit GX/GHC reading)
    const text = typeof input === 'string' ? input : (input && input.text) || '';
    const explicitReading = typeof input === 'object' && input && input.reading ? String(input.reading).trim() : '';

    const rawPhrases = extractTangutUnits(text);
    const feet = [];

    if (rawPhrases.length > 0) {
      // Special case: single word/character with an explicit reading matching the chosen system
      if (rawPhrases.length === 1 && rawPhrases[0].length === 1 && explicitReading && system === 'gx202411') {
        const ch = rawPhrases[0][0];
        const rec = lookupChar ? lookupChar(ch) : null;
        const r = (rec && rec.gx) || explicitReading;
        const parsed = parseReading(r, system, true);
        if (parsed) {
          parsed.char = ch;
          return [[parsed]];
        }
      }

      for (const phrase of rawPhrases) {
        const chunks = chunkPhrase(phrase);
        for (const chunk of chunks) {
          const syls = [];
          chunk.forEach((ch, idx) => {
            const rec = lookupChar ? lookupChar(ch) : null;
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

    // Fallback: explicit Latin/IPA reading string (e.g., "rur¹ puh¹" or "pə¹nnə²")
    const src = explicitReading || text;
    if (src) {
      const tokens = src.split(/[\s\.·]+/).filter(Boolean);
      const syls = [];
      tokens.forEach((tok, idx) => {
        const parsed = parseReading(tok, system, idx === 0);
        if (parsed) syls.push(parsed);
      });
      if (syls.length) feet.push(syls);
    }
    return feet;
  }

  // -------------------- Browser Audio Controller & LRU Cache --------------------

  let prefs = loadPrefs();
  let audioCtx = null;
  let activeSource = null;
  let activeKey = null;
  let activeBtn = null;
  let playSeq = 0;
  const bufferCache = new Map(); // cacheKey -> { buffer, ipa }
  const MAX_CACHE = 64;
  const listeners = new Set();

  function emitState(state) {
    for (const fn of listeners) {
      try { fn(state); } catch { /* ignore */ }
    }
  }

  function getAudioContext() {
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

  function stop() {
    playSeq++;
    if (activeSource) {
      try { activeSource.stop(); } catch { /* ignore */ }
      try { activeSource.disconnect(); } catch { /* ignore */ }
      activeSource = null;
    }
    activeKey = null;
    clearActiveBtn();
    emitState({ status: 'idle', key: null, ipa: '', text: '' });
  }

  async function speak(input, opts) {
    const options = opts || {};
    const text = typeof input === 'string' ? input : (input && input.text) || '';
    const reading = typeof input === 'object' && input && input.reading ? input.reading : '';
    const system = options.system || prefs.system;
    const voice = options.voice || prefs.voice;
    const rate = options.rate || prefs.rate;
    const btn = options.button || null;
    const key = `${system}|${voice}|${rate}|${text}|${reading}`;

    // Toggle stop if clicking the currently playing button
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
          bufferCache.delete(oldest);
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
        emitState({ status: 'error', key: null, text, error: err && err.message ? err.message : String(err) });
      }
      throw err;
    }
  }

  function getPrefs() {
    return { ...prefs };
  }

  function setPrefs(patch) {
    prefs = {
      system: patch.system === 'ghc' ? 'ghc' : (patch.system === 'gx202411' ? 'gx202411' : prefs.system),
      voice: patch.voice === 'female' ? 'female' : (patch.voice === 'male' ? 'male' : prefs.voice),
      rate: patch.rate != null ? Number(patch.rate) : prefs.rate,
    };
    savePrefs(prefs);
    emitState({ status: activeSource ? 'playing' : 'idle', prefs: { ...prefs } });
    return { ...prefs };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  const api = {
    wasmUrl: 'wasm/chimera.wasm',
    _defaultLookup: null,
    setDefaultLookup(fn) { api._defaultLookup = fn; },
    getPrefs,
    setPrefs,
    subscribe,
    speak,
    stop,
    // Low-level exports for Node.js testing & diagnostics
    parseGX202411,
    parseGHC,
    parseReading,
    resolveTextToFeet,
    assignProsodicTones,
    ensureWasm,
    buildTangutPlan,
    renderGesturesToPCM,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.VyutpattiSynth = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
