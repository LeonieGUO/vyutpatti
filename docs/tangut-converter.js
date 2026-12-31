/* ============================================================================
 * Vyutpatti Online — Tangut Font Converter V1.5.1 Engine (Browser-Native)
 * 1:1 port of server/src/tangutConverterService.ts & TangutConverterView.tsx:
 *   - Auto-detection for plain text & font-aware OOXML Word (.docx)
 *   - Jing Yongshi (JYS/XXZT), Taiwan tangut, Taiwan XMXH (PUA), L08 <-> Unicode
 *   - Zero-dependency browser ZIP/OOXML (.docx) reader & writer preserving
 *     100% original layout, tables, footnotes, endnotes, headers/footers & comments
 *   - Per-font inventory inspector & manual per-font override re-conversion
 *   - Word export Unicode font selector (Tangut N4694 / Noto Serif / BabelStone / Yinchuan)
 * ============================================================================ */
(function () {
  'use strict';

  const WORD_FONT_STORAGE_KEY = 'vyutpatti.converter.outputWordFont';

  const SCHEMES = [
    { id: 'auto', zh: '自動偵測 (Auto)', en: 'Auto-Detect (Font-Aware)' },
    { id: 'unicode', zh: 'Unicode 標準西夏文 (Tangut N4694 / Noto Serif Tangut)', en: 'Standard Unicode Tangut (N4694 / Noto Serif)' },
    { id: 'jys', zh: '景永時西夏字體 (西夏字体 / 西夏古籍字库)', en: 'Jing Yongshi Font (JYS / XXZT)' },
    { id: 'tw_tangut', zh: '台灣 tangut 字體 (TW)', en: 'Taiwan tangut Font (TW)' },
    { id: 'tw_xmxh', zh: '台灣新明細黑西夏字體 (TW PUA)', en: 'Taiwan XMXH Font (PUA)' },
    { id: 'lid', zh: '李範文《夏漢字典》編號 (L08-xxxx)', en: 'Li Fanwen Dict ID (L08-xxxx)' },
  ];

  const SCHEME_SHORT = {
    auto: { zh: '自動偵測', en: 'Auto' },
    unicode: { zh: 'Unicode 標準西夏文', en: 'Unicode Tangut' },
    jys: { zh: '景永時字體', en: 'JYS / XXZT' },
    tw_tangut: { zh: '台灣 tangut 字體', en: 'TW tangut' },
    tw_xmxh: { zh: '台灣新明細黑', en: 'TW XMXH' },
    lid: { zh: '李範文序號 (L08)', en: 'LFW L08' },
  };

  const PRESETS = [
    { zh: 'Word 智慧偵測 → Unicode', en: 'Word Auto → Unicode', src: 'auto', tgt: 'unicode' },
    { zh: '景永時 → Unicode', en: 'JYS → Unicode', src: 'jys', tgt: 'unicode' },
    { zh: '台灣 tangut → Unicode', en: 'TW tangut → Unicode', src: 'tw_tangut', tgt: 'unicode' },
    { zh: '新明細黑 → Unicode', en: 'XMXH → Unicode', src: 'tw_xmxh', tgt: 'unicode' },
    { zh: 'Unicode → 景永時', en: 'Unicode → JYS', src: 'unicode', tgt: 'jys' },
    { zh: 'Unicode → 李範文編號', en: 'Unicode → L08 ID', src: 'unicode', tgt: 'lid' },
  ];

  const WORD_UNICODE_FONTS = [
    { value: 'Tangut N4694', zh: 'Tangut N4694（預設推薦）', en: 'Tangut N4694 (Recommended)' },
    { value: 'Noto Serif Tangut', zh: 'Noto Serif Tangut（思源西夏宋體）', en: 'Noto Serif Tangut' },
    { value: 'BabelStone Tangut', zh: 'BabelStone Tangut', en: 'BabelStone Tangut' },
    { value: 'Tangut Yinchuan', zh: 'Tangut Yinchuan（銀川體）', en: 'Tangut Yinchuan' },
  ];

  const state = {
    maps: null,
    mapsPromise: null,
    mode: 'text', // 'text' | 'file'
    sourceFont: 'auto',
    targetFont: 'unicode',
    inputText: '',
    textResult: null,
    selectedFile: null,
    fileBuffer: null,
    fileResult: null,
    fileLoading: false,
    fontOverrides: {},
    showFontInventory: false,
    outputWordFont: 'Tangut N4694',
    error: '',
  };

  try {
    const saved = window.localStorage.getItem(WORD_FONT_STORAGE_KEY);
    if (saved && WORD_UNICODE_FONTS.some((f) => f.value === saved)) {
      state.outputWordFont = saved;
    }
  } catch (_) {}

  function isEn() {
    return document.documentElement.getAttribute('data-lang') === 'en';
  }
  function t(zh, en) {
    return isEn() ? en : zh;
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeScheme(s) {
    if (s === 'tw') return 'tw_tangut';
    if (s === 'xmxh') return 'tw_xmxh';
    if (s === 'l08') return 'lid';
    return s || 'auto';
  }

  async function ensureMaps() {
    if (state.maps) return state.maps;
    if (!state.mapsPromise) {
      state.mapsPromise = fetch('./webdata/font_maps.json')
        .then((res) => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then((data) => {
          state.maps = data;
          return data;
        });
    }
    return state.mapsPromise;
  }

  /* ==================== Core Character Mapping ==================== */

  function isUnicodeTangutChar(cp) {
    return (cp >= 0x17000 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f);
  }
  function isPuaChar(cp) {
    return cp >= 0xe000 && cp <= 0xf8ff;
  }

  function detectTextTangutScheme(text, maps) {
    if (/L08-\d{1,4}/i.test(text)) return 'lid';
    let uniCount = 0;
    let puaCount = 0;
    let jysHit = 0;
    let twHit = 0;
    const chars = Array.from(text);
    const lim = Math.min(chars.length, 600);
    for (let i = 0; i < lim; i++) {
      const ch = chars[i];
      const cp = ch.codePointAt(0) || 0;
      if (isUnicodeTangutChar(cp)) uniCount++;
      else if (isPuaChar(cp)) puaCount++;
      else {
        if (maps.jysToUni[ch]) jysHit++;
        if (maps.twTangutToUni[ch]) twHit++;
      }
    }
    if (uniCount > 0) return 'unicode';
    if (puaCount > 0) return 'tw_xmxh';
    if (twHit > jysHit && twHit > 0) return 'tw_tangut';
    return 'jys';
  }

  function mapUnicodeToTarget(uniChar, targetFont, maps) {
    switch (targetFont) {
      case 'unicode': return uniChar;
      case 'jys': return maps.uniToJys[uniChar] ?? null;
      case 'tw_tangut': return maps.uniToTwTangut[uniChar] ?? null;
      case 'tw_xmxh': return maps.uniToTwXmxh[uniChar] ?? null;
      case 'lid': return maps.uniToLid[uniChar] ?? null;
      default: return null;
    }
  }

  function convertTangutText(text, sourceFont, targetFont, maps) {
    const src = normalizeScheme(sourceFont || 'auto');
    const tgt = normalizeScheme(targetFont || 'unicode');
    const resolvedSource = src === 'auto' ? detectTextTangutScheme(text, maps) : src;

    let convertedCount = 0;
    let unchangedCount = 0;
    const unmappedSet = new Set();

    if (resolvedSource === tgt) {
      return {
        output: text,
        convertedCount: 0,
        unchangedCount: Array.from(text).length,
        unmappedChars: [],
        detectedSource: resolvedSource,
        sourceFont: src,
        targetFont: tgt,
      };
    }

    if (resolvedSource === 'lid') {
      const output = text.replace(/L08-(\d{1,4})/gi, (full, num) => {
        const key = 'L08-' + parseInt(num, 10);
        const uni = maps.lidToUni[key] || maps.lidToUni['L08-' + String(num).padStart(4, '0')];
        if (!uni) {
          unmappedSet.add(full);
          unchangedCount++;
          return full;
        }
        const mapped = mapUnicodeToTarget(uni, tgt, maps);
        if (!mapped) {
          unmappedSet.add(full);
          unchangedCount++;
          return full;
        }
        convertedCount++;
        return mapped;
      });
      return {
        output,
        convertedCount,
        unchangedCount,
        unmappedChars: Array.from(unmappedSet).slice(0, 60),
        detectedSource: resolvedSource,
        sourceFont: src,
        targetFont: tgt,
      };
    }

    const chars = Array.from(text);
    const outParts = [];
    let prevWasLid = false;

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const cp = ch.codePointAt(0) || 0;
      let uni = null;

      if (resolvedSource === 'unicode') {
        if (isUnicodeTangutChar(cp)) uni = ch;
      } else if (resolvedSource === 'jys') {
        uni = maps.jysToUni[ch] ?? null;
      } else if (resolvedSource === 'tw_tangut') {
        uni = maps.twTangutToUni[ch] ?? null;
      } else if (resolvedSource === 'tw_xmxh') {
        uni = maps.twXmxhToUni[ch] ?? null;
      }

      if (uni) {
        const mapped = mapUnicodeToTarget(uni, tgt, maps);
        if (mapped) {
          if (tgt === 'lid' && prevWasLid) outParts.push(' ');
          outParts.push(mapped);
          prevWasLid = tgt === 'lid';
          convertedCount++;
        } else {
          outParts.push(ch);
          prevWasLid = false;
          unmappedSet.add(ch);
          unchangedCount++;
        }
      } else {
        outParts.push(ch);
        prevWasLid = false;
        unchangedCount++;
      }
    }

    return {
      output: outParts.join(''),
      convertedCount,
      unchangedCount,
      unmappedChars: Array.from(unmappedSet).slice(0, 60),
      detectedSource: resolvedSource,
      sourceFont: src,
      targetFont: tgt,
    };
  }

  /* ==================== Zero-Dependency Browser ZIP Engine ==================== */

  const CRC_TABLE = (function () {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  async function runStreamTransform(bytes, stream) {
    const writer = stream.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const reader = stream.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error(t('目前瀏覽器不支援原生 ZIP 解壓（請更新至最新版 Chrome / Safari / Firefox）。', 'Browser does not support DecompressionStream.'));
    }
    return runStreamTransform(bytes, new DecompressionStream('deflate-raw'));
  }

  async function deflateRaw(bytes) {
    if (typeof CompressionStream === 'undefined') return null;
    return runStreamTransform(bytes, new CompressionStream('deflate-raw'));
  }

  function parseZipArchive(arrayBuffer) {
    const bytes = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);
    const dec = new TextDecoder('utf-8');

    // Locate End of Central Directory (EOCD) signature 0x06054b50 from tail
    let eocdPos = -1;
    const minPos = Math.max(0, bytes.length - 65557);
    for (let i = bytes.length - 22; i >= minPos; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) {
        eocdPos = i;
        break;
      }
    }
    if (eocdPos < 0) {
      throw new Error(t('無法識別的 .docx 檔案（非有效 ZIP 結構）。', 'Invalid .docx archive (missing ZIP EOCD).'));
    }

    const totalEntries = dv.getUint16(eocdPos + 10, true);
    const cdOffset = dv.getUint32(eocdPos + 16, true);
    const entries = [];
    let pos = cdOffset;

    for (let i = 0; i < totalEntries; i++) {
      if (pos + 46 > bytes.length || dv.getUint32(pos, true) !== 0x02014b50) break;
      const flags = dv.getUint16(pos + 8, true);
      const method = dv.getUint16(pos + 10, true);
      const modTime = dv.getUint16(pos + 12, true);
      const modDate = dv.getUint16(pos + 14, true);
      const entryCrc = dv.getUint32(pos + 16, true);
      const compSize = dv.getUint32(pos + 20, true);
      const uncompSize = dv.getUint32(pos + 24, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const commentLen = dv.getUint16(pos + 32, true);
      const extAttr = dv.getUint32(pos + 38, true);
      const localOffset = dv.getUint32(pos + 42, true);
      const nameBytes = bytes.slice(pos + 46, pos + 46 + nameLen);
      const name = dec.decode(nameBytes);

      // Compute compressed payload slice from local file header
      let compData = new Uint8Array(0);
      if (localOffset + 30 <= bytes.length && dv.getUint32(localOffset, true) === 0x04034b50) {
        const lNameLen = dv.getUint16(localOffset + 26, true);
        const lExtraLen = dv.getUint16(localOffset + 28, true);
        const dataStart = localOffset + 30 + lNameLen + lExtraLen;
        compData = bytes.slice(dataStart, dataStart + compSize);
      }

      entries.push({
        name,
        nameBytes,
        flags: flags & ~0x08, // clear data-descriptor bit on re-pack
        method,
        modTime,
        modDate,
        crc: entryCrc,
        compSize,
        uncompSize,
        extAttr,
        compData,
        modifiedBytes: null,
      });

      pos += 46 + nameLen + extraLen + commentLen;
    }

    return {
      entries,
      byName: new Map(entries.map((e) => [e.name, e])),
    };
  }

  async function readZipEntryText(entry) {
    if (!entry) return null;
    const dec = new TextDecoder('utf-8');
    if (entry.modifiedBytes) return dec.decode(entry.modifiedBytes);
    if (entry.method === 0) return dec.decode(entry.compData);
    if (entry.method === 8) {
      const raw = await inflateRaw(entry.compData);
      return dec.decode(raw);
    }
    throw new Error('Unsupported ZIP compression method: ' + entry.method);
  }

  async function buildZipBlob(archive) {
    const enc = new TextEncoder();
    const localParts = [];
    const cdParts = [];
    let offset = 0;

    for (const entry of archive.entries) {
      let method = entry.method;
      let crc = entry.crc;
      let compData = entry.compData;
      let uncompSize = entry.uncompSize;
      const flags = entry.flags | 0x0800; // UTF-8 filename flag

      if (entry.modifiedBytes != null) {
        const raw = entry.modifiedBytes;
        uncompSize = raw.length;
        crc = crc32(raw);
        const deflated = await deflateRaw(raw);
        if (deflated && deflated.length < raw.length) {
          method = 8;
          compData = deflated;
        } else {
          method = 0;
          compData = raw;
        }
      }

      const nameBytes = entry.nameBytes || enc.encode(entry.name);
      const localHdr = new Uint8Array(30 + nameBytes.length);
      const ldv = new DataView(localHdr.buffer);
      ldv.setUint32(0, 0x04034b50, true);
      ldv.setUint16(4, 20, true);
      ldv.setUint16(6, flags, true);
      ldv.setUint16(8, method, true);
      ldv.setUint16(10, entry.modTime || 0, true);
      ldv.setUint16(12, entry.modDate || 0, true);
      ldv.setUint32(14, crc, true);
      ldv.setUint32(18, compData.length, true);
      ldv.setUint32(22, uncompSize, true);
      ldv.setUint16(26, nameBytes.length, true);
      ldv.setUint16(28, 0, true);
      localHdr.set(nameBytes, 30);

      localParts.push(localHdr, compData);

      const cdHdr = new Uint8Array(46 + nameBytes.length);
      const cdv = new DataView(cdHdr.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint16(8, flags, true);
      cdv.setUint16(10, method, true);
      cdv.setUint16(12, entry.modTime || 0, true);
      cdv.setUint16(14, entry.modDate || 0, true);
      cdv.setUint32(16, crc, true);
      cdv.setUint32(20, compData.length, true);
      cdv.setUint32(24, uncompSize, true);
      cdv.setUint16(28, nameBytes.length, true);
      cdv.setUint16(30, 0, true);
      cdv.setUint16(32, 0, true);
      cdv.setUint16(34, 0, true);
      cdv.setUint16(36, 0, true);
      cdv.setUint32(38, entry.extAttr || 0, true);
      cdv.setUint32(42, offset, true);
      cdHdr.set(nameBytes, 46);
      cdParts.push(cdHdr);

      offset += localHdr.length + compData.length;
    }

    let cdSize = 0;
    for (const p of cdParts) cdSize += p.length;

    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(4, 0, true);
    edv.setUint16(6, 0, true);
    edv.setUint16(8, archive.entries.length, true);
    edv.setUint16(10, archive.entries.length, true);
    edv.setUint32(12, cdSize, true);
    edv.setUint32(16, offset, true);
    edv.setUint16(20, 0, true);

    return new Blob([...localParts, ...cdParts, eocd], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
  }

  /* ==================== OOXML Font-Aware .docx Engine ==================== */

  function normalizeFontName(fontName) {
    return String(fontName || '').replace(/^[A-Z]{6}\+/, '').trim();
  }

  function classifyDocxFontName(fontName) {
    const f = normalizeFontName(fontName);
    if (!f) return null;
    const low = f.toLowerCase();

    if (
      low.includes('n4694') ||
      low.includes('babelstone') ||
      low.includes('yinchuan') ||
      low.includes('noto serif tangut') ||
      low.includes('noto sans tangut') ||
      low.includes('notoseriftangut') ||
      low.includes('notosanstangut') ||
      low.includes('tangut unicode') ||
      low.includes('new tangut') ||
      f.includes('Noto西夏') ||
      f.includes('西夏银川') ||
      f.includes('西夏銀川') ||
      f.includes('银川体') ||
      f.includes('銀川體')
    ) {
      return 'unicode';
    }
    if (f.includes('新明細黑') || f.includes('新明细黑') || low.includes('xmxh')) {
      return 'tw_xmxh';
    }
    if (
      f.includes('台灣西夏') ||
      f.includes('臺灣西夏') ||
      f.includes('中研院西夏') ||
      f.includes('史語所西夏') ||
      low === 'tangut' ||
      low === 'tangut font' ||
      low === 'tangut_tw' ||
      low === 'tanguttw' ||
      /^tangut[\s_-]?(?:1|2|tw|font|regular|bold|normal)?$/i.test(f) ||
      low.startsWith('tangut ')
    ) {
      return 'tw_tangut';
    }
    if (
      f.includes('西夏字体') ||
      f.includes('西夏字體') ||
      f.includes('西夏古籍') ||
      f.includes('西夏字库') ||
      f.includes('西夏字庫') ||
      f.includes('西夏') ||
      f.includes('景永时') ||
      f.includes('景永時') ||
      f.includes('党项') ||
      f.includes('黨項') ||
      f.includes('夏文') ||
      f.includes('夏字') ||
      f.includes('李范文') ||
      f.includes('李範文') ||
      low.includes('xxzt') ||
      low.includes('jys') ||
      low.includes('jingyongshi') ||
      low.includes('xixia') ||
      low.includes('ningxia') ||
      low.includes('fzxx') ||
      low.includes('fzzidiansongyi') ||
      low.includes('tangutold') ||
      low.includes('tangut_old')
    ) {
      return 'jys';
    }
    return null;
  }

  function decodeXmlEntities(str) {
    return str
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_m, dec) => {
        const cp = Number(dec);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : _m;
      })
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : _m;
      })
      .replace(/&amp;/g, '&');
  }

  function encodeXmlEntities(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function targetFontWordName(targetFont, customWordFont) {
    const trimmed = (customWordFont || '').trim();
    if (trimmed && targetFont === 'unicode') return trimmed.replace(/["<>]/g, '');
    switch (targetFont) {
      case 'unicode': return 'Tangut N4694';
      case 'jys': return '西夏字体';
      case 'tw_tangut': return 'tangut';
      case 'tw_xmxh': return '新明細黑體';
      case 'lid': return 'Times New Roman';
      default: return 'Tangut N4694';
    }
  }

  function extractFontSlotsFromTag(xmlFragment) {
    const m = xmlFragment.match(/<w:rFonts\b[^>]*>/);
    if (!m) return {};
    const tag = m[0];
    const slots = {};
    const ea = tag.match(/\bw:eastAsia=["']([^"']+)["']/);
    const ha = tag.match(/\bw:hAnsi=["']([^"']+)["']/);
    const ac = tag.match(/\bw:ascii=["']([^"']+)["']/);
    const cs = tag.match(/\bw:cs=["']([^"']+)["']/);
    if (ea && ea[1]) slots.eastAsia = decodeXmlEntities(ea[1]);
    if (ha && ha[1]) slots.hAnsi = decodeXmlEntities(ha[1]);
    if (ac && ac[1]) slots.ascii = decodeXmlEntities(ac[1]);
    if (cs && cs[1]) slots.cs = decodeXmlEntities(cs[1]);
    return slots;
  }

  function mergeFontSlots() {
    const out = {};
    for (let i = 0; i < arguments.length; i++) {
      const layer = arguments[i];
      if (!layer) continue;
      if (!out.eastAsia && layer.eastAsia) out.eastAsia = layer.eastAsia;
      if (!out.hAnsi && layer.hAnsi) out.hAnsi = layer.hAnsi;
      if (!out.ascii && layer.ascii) out.ascii = layer.ascii;
      if (!out.cs && layer.cs) out.cs = layer.cs;
    }
    return out;
  }

  function fontSlotsToList(slots) {
    const names = [];
    for (const val of [slots.eastAsia, slots.hAnsi, slots.ascii, slots.cs]) {
      if (val && !names.includes(val)) names.push(val);
    }
    return names;
  }

  function parseFontTableAliases(fontTableXml) {
    const aliases = new Map();
    if (!fontTableXml) return aliases;
    const fontRe = /<w:font\b[^>]*\bw:name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/w:font>/g;
    let fm;
    while ((fm = fontRe.exec(fontTableXml)) !== null) {
      const name = normalizeFontName(decodeXmlEntities(fm[1]));
      const altMatch = fm[2].match(/<w:altName\b[^>]*\bw:val=["']([^"']+)["']/);
      if (name && altMatch && altMatch[1]) {
        const altList = decodeXmlEntities(altMatch[1])
          .split(/[,;]/)
          .map((s) => normalizeFontName(s))
          .filter(Boolean);
        if (altList.length) aliases.set(name, altList);
      }
    }
    return aliases;
  }

  function parseWordStylesXml(stylesXml, fontTableXml) {
    const ctx = {
      styles: new Map(),
      docDefaults: {},
      defaultParagraphStyleId: undefined,
      defaultCharStyleId: undefined,
      fontAliases: parseFontTableAliases(fontTableXml),
    };
    if (!stylesXml) return ctx;

    const docDefMatch = stylesXml.match(/<w:docDefaults\b[^>]*>[\s\S]*?<\/w:docDefaults>/);
    if (docDefMatch) {
      const rPrDef = docDefMatch[0].match(/<w:rPrDefault\b[^>]*>[\s\S]*?<\/w:rPrDefault>/);
      if (rPrDef) ctx.docDefaults = extractFontSlotsFromTag(rPrDef[0]);
    }

    const styleRe = /<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g;
    let sm;
    while ((sm = styleRe.exec(stylesXml)) !== null) {
      const attrs = sm[1];
      const body = sm[2];
      const idMatch = attrs.match(/\bw:styleId=["']([^"']+)["']/);
      if (!idMatch || !idMatch[1]) continue;
      const styleId = decodeXmlEntities(idMatch[1]);
      const typeMatch = attrs.match(/\bw:type=["']([^"']+)["']/);
      const isDefault = /\bw:default=["'](?:1|true)["']/i.test(attrs);
      if (isDefault && typeMatch && typeMatch[1] === 'paragraph') ctx.defaultParagraphStyleId = styleId;
      else if (isDefault && typeMatch && typeMatch[1] === 'character') ctx.defaultCharStyleId = styleId;

      const basedOnMatch = body.match(/<w:basedOn\b[^>]*\bw:val=["']([^"']+)["']/);
      const linkMatch = body.match(/<w:link\b[^>]*\bw:val=["']([^"']+)["']/);
      const bodyWithoutPPr = body.replace(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/g, '');
      const directRPrMatch = bodyWithoutPPr.match(/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/);
      const pPrRPrMatch = body.match(/<w:pPr\b[^>]*>[\s\S]*?<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>[\s\S]*?<\/w:pPr>/);
      const styleFonts = mergeFontSlots(
        directRPrMatch ? extractFontSlotsFromTag(directRPrMatch[0]) : undefined,
        pPrRPrMatch ? extractFontSlotsFromTag(pPrRPrMatch[1]) : undefined
      );

      ctx.styles.set(styleId, {
        styleId,
        basedOn: basedOnMatch && basedOnMatch[1] ? decodeXmlEntities(basedOnMatch[1]) : undefined,
        link: linkMatch && linkMatch[1] ? decodeXmlEntities(linkMatch[1]) : undefined,
        fonts: styleFonts,
      });
    }
    return ctx;
  }

  function resolveStyleFonts(ctx, styleId) {
    if (!styleId) return {};
    const layers = [];
    const visited = new Set();
    const queue = [styleId];
    while (queue.length) {
      const curr = queue.shift();
      if (visited.has(curr)) continue;
      visited.add(curr);
      const info = ctx.styles.get(curr);
      if (!info) continue;
      layers.push(info.fonts);
      if (info.link && !visited.has(info.link)) queue.push(info.link);
      if (info.basedOn && !visited.has(info.basedOn)) queue.push(info.basedOn);
    }
    return mergeFontSlots.apply(null, layers);
  }

  function findBalancedElementEnd(xml, startIdx, tagName) {
    const openEnd = xml.indexOf('>', startIdx);
    if (openEnd === -1) return -1;
    if (xml[openEnd - 1] === '/') return openEnd + 1;
    const tokenRe = new RegExp('<(\\/?)' + tagName + '(?=[\\s/>])[^>]*>', 'g');
    tokenRe.lastIndex = openEnd + 1;
    let depth = 1;
    let m;
    while ((m = tokenRe.exec(xml)) !== null) {
      const full = m[0];
      const isClose = m[1] === '/';
      if (!isClose && full.endsWith('/>')) continue;
      if (isClose) {
        depth--;
        if (depth === 0) return tokenRe.lastIndex;
      } else {
        depth++;
      }
    }
    return -1;
  }

  function extractDirectRPrSlice(runXml) {
    const openEnd = runXml.indexOf('>');
    if (openEnd === -1) return null;
    const rPrIdx = runXml.indexOf('<w:rPr', openEnd + 1);
    if (rPrIdx === -1) return null;
    const nextChar = runXml[rPrIdx + 6];
    if (nextChar !== '>' && nextChar !== '/' && nextChar !== ' ' && nextChar !== '\t' && nextChar !== '\n' && nextChar !== '\r') {
      return null;
    }
    const end = findBalancedElementEnd(runXml, rPrIdx, 'w:rPr');
    if (end === -1) return null;
    return { start: rPrIdx, end, xml: runXml.slice(rPrIdx, end) };
  }

  function replaceRunFont(runXml, newFontName) {
    const safeFont = newFontName.replace(/["<>]/g, '');
    const rFontsTag = `<w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}"/>`;
    const rPrSlice = extractDirectRPrSlice(runXml);
    if (rPrSlice) {
      const rPr = rPrSlice.xml;
      let updatedRPr;
      if (/^<w:rPr\b[^>]*\/>$/.test(rPr)) {
        updatedRPr = `<w:rPr>${rFontsTag}</w:rPr>`;
      } else if (/<w:rFonts\b[^>]*\/>/.test(rPr)) {
        updatedRPr = rPr.replace(/<w:rFonts\b[^>]*\/>/, rFontsTag);
      } else if (/<w:rFonts\b[^>]*>[\s\S]*?<\/w:rFonts>/.test(rPr)) {
        updatedRPr = rPr.replace(/<w:rFonts\b[^>]*>[\s\S]*?<\/w:rFonts>/, rFontsTag);
      } else {
        updatedRPr = rPr.replace(/(<w:rPr\b[^>]*>)/, `$1${rFontsTag}`);
      }
      return runXml.slice(0, rPrSlice.start) + updatedRPr + runXml.slice(rPrSlice.end);
    }
    return runXml.replace(/(<w:r\b[^>]*>)/, `$1<w:rPr>${rFontsTag}</w:rPr>`);
  }

  function extractParagraphInheritedFonts(pXml, stylesCtx) {
    const openEnd = pXml.indexOf('>');
    if (openEnd === -1) return stylesCtx.docDefaults;
    const afterOpen = pXml.slice(openEnd + 1);
    const firstChildBreak = afterOpen.search(/<w:(?:r|p)(?=[\s/>])/);
    const head = firstChildBreak === -1 ? afterOpen : afterOpen.slice(0, firstChildBreak);
    const pPrMatch = head.match(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/);

    let pDirectFonts = {};
    let pStyleId = stylesCtx.defaultParagraphStyleId;
    if (pPrMatch) {
      const pPr = pPrMatch[0];
      const pStyleMatch = pPr.match(/<w:pStyle\b[^>]*\bw:val=["']([^"']+)["']/);
      if (pStyleMatch && pStyleMatch[1]) pStyleId = decodeXmlEntities(pStyleMatch[1]);
      const pRPrMatch = pPr.match(/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/);
      if (pRPrMatch) pDirectFonts = extractFontSlotsFromTag(pRPrMatch[0]);
    }
    const pStyleFonts = resolveStyleFonts(stylesCtx, pStyleId);
    return mergeFontSlots(pDirectFonts, pStyleFonts, stylesCtx.docDefaults);
  }

  function resolveLeafRunFonts(runXml, paraInheritedFonts, stylesCtx) {
    const rPrSlice = extractDirectRPrSlice(runXml);
    let directFonts = {};
    let rStyleId = stylesCtx.defaultCharStyleId;
    if (rPrSlice) {
      const rPr = rPrSlice.xml;
      directFonts = extractFontSlotsFromTag(rPr);
      const rStyleMatch = rPr.match(/<w:rStyle\b[^>]*\bw:val=["']([^"']+)["']/);
      if (rStyleMatch && rStyleMatch[1]) rStyleId = decodeXmlEntities(rStyleMatch[1]);
    }
    const rStyleFonts = resolveStyleFonts(stylesCtx, rStyleId);
    return fontSlotsToList(mergeFontSlots(directFonts, rStyleFonts, paraInheritedFonts, stylesCtx.docDefaults));
  }

  function walkAndTransformWordXml(xml, stylesCtx, inheritedParaFonts, onLeafRun) {
    const tokenRe = /<w:(p|r)(?=[\s/>])[^>]*>/g;
    let cursor = 0;
    let out = '';

    while (cursor < xml.length) {
      tokenRe.lastIndex = cursor;
      const m = tokenRe.exec(xml);
      if (!m) {
        out += xml.slice(cursor);
        break;
      }
      const matchStart = m.index;
      const tag = m[1];
      const openTag = m[0];
      out += xml.slice(cursor, matchStart);

      if (openTag.endsWith('/>')) {
        out += openTag;
        cursor = matchStart + openTag.length;
        continue;
      }
      const elemEnd = findBalancedElementEnd(xml, matchStart, 'w:' + tag);
      if (elemEnd === -1) {
        out += openTag;
        cursor = matchStart + openTag.length;
        continue;
      }
      const elemXml = xml.slice(matchStart, elemEnd);
      const closeTag = '</w:' + tag + '>';
      const innerXml = elemXml.slice(openTag.length, elemXml.length - closeTag.length);

      if (tag === 'p') {
        const nextParaFonts = extractParagraphInheritedFonts(elemXml, stylesCtx);
        out += openTag + walkAndTransformWordXml(innerXml, stylesCtx, nextParaFonts, onLeafRun) + closeTag;
      } else if (/<w:(?:r|p)(?=[\s/>])/.test(innerXml)) {
        out += openTag + walkAndTransformWordXml(innerXml, stylesCtx, inheritedParaFonts, onLeafRun) + closeTag;
      } else {
        const effectiveFonts = resolveLeafRunFonts(elemXml, inheritedParaFonts, stylesCtx);
        out += onLeafRun(elemXml, effectiveFonts);
      }
      cursor = elemEnd;
    }
    return out;
  }

  function classifyFontWithAliases(fontName, fontAliases) {
    const direct = classifyDocxFontName(fontName);
    if (direct) return direct;
    if (!fontAliases) return null;
    const alts = fontAliases.get(normalizeFontName(fontName));
    if (!alts) return null;
    for (const alt of alts) {
      const cls = classifyDocxFontName(alt);
      if (cls) return cls;
    }
    return null;
  }

  function resolveRunSchemeFromFonts(opts) {
    const { fonts, rawText, sourceFont, targetFont, hasExplicitLegacyFont, fontOverrides, maps, fontAliases } = opts;
    const normalizedFonts = fonts.map(normalizeFontName).filter(Boolean);
    const primaryFont = normalizedFonts[0] || '(未指定字體)';

    if (fontOverrides) {
      for (const fn of normalizedFonts) {
        const ov = fontOverrides[fn];
        if (ov) return { primaryFont: fn, effectiveSource: ov === 'ignore' ? null : ov, overrideApplied: ov };
      }
      if (!normalizedFonts.length && fontOverrides['(未指定字體)']) {
        const ov = fontOverrides['(未指定字體)'];
        return { primaryFont: '(未指定字體)', effectiveSource: ov === 'ignore' ? null : ov, overrideApplied: ov };
      }
    }

    const rawChars = Array.from(rawText);
    const hasUnicodeTangutChars = rawChars.some((c) => isUnicodeTangutChar(c.codePointAt(0) || 0));
    let matchedFont = null;
    let runScheme = null;
    let fallbackUnicodeFont = null;

    for (const fn of normalizedFonts) {
      const cls = classifyFontWithAliases(fn, fontAliases);
      if (!cls) continue;
      if (cls === 'unicode' && targetFont === 'unicode' && !hasUnicodeTangutChars) {
        if (!fallbackUnicodeFont) fallbackUnicodeFont = fn;
        continue;
      }
      matchedFont = fn;
      runScheme = cls;
      break;
    }
    if (!runScheme && fallbackUnicodeFont) {
      matchedFont = fallbackUnicodeFont;
      runScheme = 'unicode';
    }

    const displayFont = matchedFont || primaryFont;
    let effectiveSource = null;
    if (sourceFont === 'auto') {
      if (runScheme) effectiveSource = runScheme;
      else if (rawText) {
        if (hasUnicodeTangutChars) effectiveSource = 'unicode';
        else if (rawChars.some((c) => isPuaChar(c.codePointAt(0) || 0) && Boolean(maps.twXmxhToUni[c]))) effectiveSource = 'tw_xmxh';
        else if (targetFont !== 'lid' && /L08-\d{1,4}/i.test(rawText)) effectiveSource = 'lid';
      }
    } else if (sourceFont === 'unicode' || sourceFont === 'lid') {
      effectiveSource = sourceFont;
    } else if (hasExplicitLegacyFont) {
      if (runScheme === sourceFont) effectiveSource = sourceFont;
      else if (sourceFont === 'tw_xmxh' && rawChars.some((c) => isPuaChar(c.codePointAt(0) || 0) && Boolean(maps.twXmxhToUni[c]))) {
        effectiveSource = 'tw_xmxh';
      }
    } else {
      effectiveSource = sourceFont;
    }
    return { primaryFont: displayFont, effectiveSource, overrideApplied: effectiveSource };
  }

  function extractPlainTextFromWordXml(xml) {
    const paras = [];
    const pRe = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
    let pm;
    while ((pm = pRe.exec(xml)) !== null) {
      let line = '';
      const tRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
      let tm;
      while ((tm = tRe.exec(pm[0])) !== null) line += decodeXmlEntities(tm[1]);
      if (line.trim()) paras.push(line);
    }
    return paras.join('\n');
  }

  function classifyWordXmlPart(xmlPath) {
    const low = xmlPath.toLowerCase();
    if (low.includes('footnote')) return { bucket: 'footnotes', label: '腳註' };
    if (low.includes('endnote')) return { bucket: 'endnotes', label: '尾註' };
    if (low.includes('comment')) return { bucket: 'comments', label: '批註' };
    if (low.includes('header') || low.includes('footer')) return { bucket: 'headersFooters', label: '頁首頁尾' };
    return { bucket: 'body', label: '正文' };
  }

  function decodeWordSymChar(hexCode) {
    const cp = parseInt(String(hexCode || '').trim(), 16);
    if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return null;
    return String.fromCodePoint(cp);
  }

  function recordFontSample(map, fontName, plainText, appliedScheme, convertedDelta, locationLabel, fontAliases) {
    const cleanName = normalizeFontName(fontName) || '(未指定字體)';
    const nonWs = Array.from(plainText.replace(/\s+/g, '')).length;
    if (nonWs === 0 && convertedDelta === 0) return;
    let entry = map.get(cleanName);
    if (!entry) {
      entry = {
        name: cleanName,
        runCount: 0,
        charCount: 0,
        convertedCount: 0,
        detectedScheme: cleanName === '(未指定字體)' ? null : classifyFontWithAliases(cleanName, fontAliases),
        appliedScheme: null,
        sample: '',
        locations: new Set(),
      };
      map.set(cleanName, entry);
    }
    entry.runCount += 1;
    entry.charCount += nonWs;
    entry.convertedCount += convertedDelta;
    if (locationLabel) entry.locations.add(locationLabel);
    if (appliedScheme) entry.appliedScheme = appliedScheme;
    if (entry.sample.length < 28) {
      const clean = plainText.replace(/\s+/g, ' ').trim();
      if (clean) {
        entry.sample = (entry.sample ? entry.sample + ' ' : '') + clean;
        if (entry.sample.length > 28) entry.sample = entry.sample.slice(0, 28) + '…';
      }
    }
  }

  async function convertDocxArrayBuffer(arrayBuffer, filename, sourceFont, targetFont, fontOverrides, outputWordFont, maps) {
    const archive = parseZipArchive(arrayBuffer);
    const xmlEntries = archive.entries.filter(
      (e) =>
        /^word\/(?:document|footnotes|endnotes|comments|header|footer)\d*\.xml$/i.test(e.name) ||
        /^word\/glossary\/document\.xml$/i.test(e.name)
    );
    if (!xmlEntries.length) {
      throw new Error(t('此 .docx 檔案未包含 word/document.xml 正文。', 'No word/document.xml found in .docx.'));
    }

    const stylesXml = await readZipEntryText(archive.byName.get('word/styles.xml'));
    const fontTableXml = await readZipEntryText(archive.byName.get('word/fontTable.xml'));
    const stylesCtx = parseWordStylesXml(stylesXml, fontTableXml);

    let totalConverted = 0;
    let totalUnchanged = 0;
    const unmappedSet = new Set();
    const detectedFontsInDoc = {};
    const fontInventory = new Map();
    const schemeHits = {};
    const partStats = { body: 0, footnotes: 0, endnotes: 0, headersFooters: 0, comments: 0 };
    const newFontName = targetFontWordName(targetFont, outputWordFont);

    let hasExplicitLegacyFont = false;
    const xmlCache = new Map();

    for (const entry of xmlEntries) {
      const xml = await readZipEntryText(entry);
      if (xml == null) continue;
      xmlCache.set(entry.name, xml);
      walkAndTransformWordXml(xml, stylesCtx, stylesCtx.docDefaults, (runXml, effectiveFonts) => {
        const fontsToInspect = effectiveFonts.slice();
        const symFontRe = /<w:sym\b[^>]*\bw:font=["']([^"']+)["'][^>]*\/>/g;
        let sm;
        while ((sm = symFontRe.exec(runXml)) !== null) {
          if (sm[1]) fontsToInspect.push(decodeXmlEntities(sm[1]));
        }
        for (const fn of fontsToInspect) {
          const cls = classifyFontWithAliases(fn, stylesCtx.fontAliases);
          if (cls && cls !== 'unicode') {
            hasExplicitLegacyFont = true;
            const cleanFn = normalizeFontName(fn);
            detectedFontsInDoc[cleanFn] = (detectedFontsInDoc[cleanFn] || 0) + 1;
          }
        }
        return runXml;
      });
    }

    let docPlainPreview = '';
    const footnotesPreviews = [];
    const endnotesPreviews = [];
    const enc = new TextEncoder();

    for (const entry of xmlEntries) {
      const xml = xmlCache.get(entry.name);
      if (xml == null) continue;
      const partInfo = classifyWordXmlPart(entry.name);
      let partChanged = false;

      const convertedXml = walkAndTransformWordXml(xml, stylesCtx, stylesCtx.docDefaults, (runXml, effectiveFonts) => {
        const symFonts = [];
        const symChars = [];
        const symInspectRe = /<w:sym\b([^>]*)\/>/g;
        let sm;
        while ((sm = symInspectRe.exec(runXml)) !== null) {
          const sf = sm[1].match(/\bw:font=["']([^"']+)["']/);
          const sc = sm[1].match(/\bw:char=["']([^"']+)["']/);
          if (sf && sf[1]) symFonts.push(decodeXmlEntities(sf[1]));
          if (sc && sc[1]) {
            const decChar = decodeWordSymChar(sc[1]);
            if (decChar) symChars.push(decChar);
          }
        }

        const tMatches = [];
        const tRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
        let tm;
        while ((tm = tRe.exec(runXml)) !== null) tMatches.push(decodeXmlEntities(tm[1]));
        const rawText = tMatches.join('') + symChars.join('');
        const runFonts = symFonts.length ? symFonts.concat(effectiveFonts) : effectiveFonts;

        const resolved = resolveRunSchemeFromFonts({
          fonts: runFonts,
          rawText,
          sourceFont,
          targetFont,
          hasExplicitLegacyFont,
          fontOverrides,
          maps,
          fontAliases: stylesCtx.fontAliases,
        });

        if (!resolved.effectiveSource || resolved.effectiveSource === targetFont) {
          recordFontSample(fontInventory, resolved.primaryFont, rawText, resolved.overrideApplied, 0, partInfo.label, stylesCtx.fontAliases);
          return runXml;
        }

        let runChanged = false;
        let runDelta = 0;
        let updatedRun = runXml.replace(/(<w:t\b[^>]*>)([\s\S]*?)(<\/w:t>)/g, (full, openTag, body, closeTag) => {
          const plain = decodeXmlEntities(body);
          if (!plain) return full;
          const res = convertTangutText(plain, resolved.effectiveSource, targetFont, maps);
          if (res.convertedCount > 0) {
            runChanged = true;
            partChanged = true;
            runDelta += res.convertedCount;
            totalConverted += res.convertedCount;
            partStats[partInfo.bucket] += res.convertedCount;
            totalUnchanged += res.unchangedCount;
            schemeHits[resolved.effectiveSource] = (schemeHits[resolved.effectiveSource] || 0) + res.convertedCount;
            res.unmappedChars.forEach((u) => unmappedSet.add(u));
            let safeOpen = openTag;
            if (/^\s|\s$/.test(res.output) && !/xml:space=/.test(safeOpen)) {
              safeOpen = safeOpen.replace('<w:t', '<w:t xml:space="preserve"');
            }
            return safeOpen + encodeXmlEntities(res.output) + closeTag;
          }
          totalUnchanged += res.unchangedCount;
          return full;
        });

        if (symChars.length) {
          updatedRun = updatedRun.replace(/<w:sym\b([^>]*)\/>/g, (full, attrs) => {
            const symFontM = attrs.match(/\bw:font=["']([^"']+)["']/);
            const symCharM = attrs.match(/\bw:char=["']([^"']+)["']/);
            if (!symCharM) return full;
            const decoded = decodeWordSymChar(symCharM[1]);
            if (!decoded) return full;
            const symScheme =
              (symFontM && resolveRunSchemeFromFonts({
                fonts: [decodeXmlEntities(symFontM[1])].concat(effectiveFonts),
                rawText: decoded,
                sourceFont,
                targetFont,
                hasExplicitLegacyFont,
                fontOverrides,
                maps,
                fontAliases: stylesCtx.fontAliases,
              }).effectiveSource) || resolved.effectiveSource;
            if (!symScheme || symScheme === targetFont) return full;
            const res = convertTangutText(decoded, symScheme, targetFont, maps);
            if (res.convertedCount > 0) {
              runChanged = true;
              partChanged = true;
              runDelta += res.convertedCount;
              totalConverted += res.convertedCount;
              partStats[partInfo.bucket] += res.convertedCount;
              schemeHits[symScheme] = (schemeHits[symScheme] || 0) + res.convertedCount;
              return '<w:t>' + encodeXmlEntities(res.output) + '</w:t>';
            }
            return full;
          });
        }

        recordFontSample(fontInventory, resolved.primaryFont, rawText, resolved.overrideApplied, runDelta, partInfo.label, stylesCtx.fontAliases);
        return runChanged ? replaceRunFont(updatedRun, newFontName) : updatedRun;
      });

      if (partChanged) entry.modifiedBytes = enc.encode(convertedXml);

      if (partInfo.bucket === 'body' && !docPlainPreview) {
        docPlainPreview = extractPlainTextFromWordXml(convertedXml);
      } else if (partInfo.bucket === 'footnotes') {
        const txt = extractPlainTextFromWordXml(convertedXml);
        if (txt) footnotesPreviews.push(txt);
      } else if (partInfo.bucket === 'endnotes') {
        const txt = extractPlainTextFromWordXml(convertedXml);
        if (txt) endnotesPreviews.push(txt);
      }
    }

    const blob = await buildZipBlob(archive);
    const baseName = filename.replace(/\.docx$/i, '');
    const outputFilename = `${baseName}_tangut_${targetFont}.docx`;

    const sections = [];
    if (docPlainPreview) sections.push(docPlainPreview);
    if (footnotesPreviews.length) sections.push('——— 腳註 (Footnotes) ———\n' + footnotesPreviews.join('\n'));
    if (endnotesPreviews.length) sections.push('——— 尾註 (Endnotes) ———\n' + endnotesPreviews.join('\n'));
    const combined = sections.join('\n\n');
    const maxLen = 40000;
    const previewTruncated = combined.length > maxLen;
    const output = previewTruncated ? combined.slice(0, maxLen) : combined;

    let topDetected = sourceFont === 'auto' ? 'jys' : sourceFont;
    let maxHits = -1;
    for (const [k, v] of Object.entries(schemeHits)) {
      if (v > maxHits) {
        maxHits = v;
        topDetected = k;
      }
    }

    const allFontsInDoc = Array.from(fontInventory.values())
      .map((item) => ({
        name: item.name,
        runCount: item.runCount,
        charCount: item.charCount,
        convertedCount: item.convertedCount,
        detectedScheme: item.detectedScheme,
        appliedScheme: item.appliedScheme,
        sample: item.sample,
        locations: Array.from(item.locations),
      }))
      .sort((a, b) => {
        const pa = (a.convertedCount > 0 ? 4 : 0) + (a.detectedScheme ? 2 : 0) + (a.appliedScheme && a.appliedScheme !== 'ignore' ? 1 : 0);
        const pb = (b.convertedCount > 0 ? 4 : 0) + (b.detectedScheme ? 2 : 0) + (b.appliedScheme && b.appliedScheme !== 'ignore' ? 1 : 0);
        if (pa !== pb) return pb - pa;
        return b.charCount - a.charCount;
      });

    return {
      output,
      convertedCount: totalConverted,
      unchangedCount: totalUnchanged,
      unmappedChars: Array.from(unmappedSet).slice(0, 60),
      detectedSource: topDetected,
      sourceFont,
      targetFont,
      filename,
      outputFilename,
      blob,
      fileType: 'docx',
      detectedFontsInDoc,
      allFontsInDoc,
      partStats,
      outputWordFont: newFontName,
      previewTruncated,
    };
  }

  /* ==================== UI Rendering & Controller ==================== */

  function schemeLabel(id) {
    const s = SCHEME_SHORT[id] || SCHEME_SHORT.auto;
    return t(s.zh, s.en);
  }

  function renderSchemeOptions(selected, includeAuto) {
    return SCHEMES.filter((s) => includeAuto || s.id !== 'auto')
      .map((s) => `<option value="${s.id}"${selected === s.id ? ' selected' : ''}>${esc(t(s.zh, s.en))}</option>`)
      .join('');
  }

  function runTextConvert() {
    if (!state.maps) return;
    if (!state.inputText.trim()) {
      state.textResult = null;
      state.error = '';
    } else {
      state.textResult = convertTangutText(state.inputText, state.sourceFont, state.targetFont, state.maps);
      state.error = '';
    }
    syncTextOutputDom();
  }

  function syncTextOutputDom() {
    const outEl = document.getElementById('conv-output');
    const statEl = document.getElementById('conv-text-stats');
    const dstLbl = document.getElementById('conv-dst-label');
    if (dstLbl) dstLbl.textContent = schemeLabel(state.targetFont);
    if (outEl) outEl.value = state.textResult ? state.textResult.output : '';
    if (statEl) {
      if (!state.textResult) {
        statEl.innerHTML = '';
      } else {
        const r = state.textResult;
        const unmappedHtml = r.unmappedChars.length
          ? ` · <span style="color:#fbbf24;">${esc(t('未對應 ' + r.unmappedChars.length + ' 字：', 'Unmapped (' + r.unmappedChars.length + '): '))}<span class="txg">${esc(r.unmappedChars.slice(0, 12).join(' '))}</span></span>`
          : '';
        statEl.innerHTML = `
          <span class="micro-badge" style="color:var(--status-verified-fg);">${esc(t('成功轉換 ' + r.convertedCount.toLocaleString() + ' 字', r.convertedCount.toLocaleString() + ' converted'))}</span>
          <span class="micro-badge">${esc(t('來源：', 'Source: ') + schemeLabel(r.detectedSource))}</span>
          <span class="micro-badge">${esc(t('保留原字 ' + r.unchangedCount.toLocaleString(), r.unchangedCount.toLocaleString() + ' unchanged'))}</span>
          ${unmappedHtml}`;
      }
    }
  }

  async function processFileBuffer() {
    if (!state.selectedFile || !state.fileBuffer) return;
    await ensureMaps();
    state.fileLoading = true;
    state.error = '';
    renderWorkspace();

    try {
      const name = state.selectedFile.name;
      const ext = (name.split('.').pop() || '').toLowerCase();

      if (ext === 'doc') {
        throw new Error(t(
          '舊版二進位 .doc 需透過 LibreOffice / Word 轉檔：請先在 Microsoft Word 中「另存新檔為 .docx」後再拖入，或安裝本機版 Vyutpatti 直接轉換 .doc。',
          'Legacy binary .doc requires desktop LibreOffice/Word conversion: please Save As .docx first or use the local Vyutpatti desktop app.'
        ));
      }
      if (ext === 'pdf') {
        throw new Error(t(
          '字體感知 PDF 整份轉檔需讀取底層嵌入字體流，請下載安裝本機版 Vyutpatti 使用，或將 PDF 匯出為 .docx 後拖入本線上引擎轉換。',
          'Font-aware PDF stream conversion requires the local Vyutpatti desktop app; or export the PDF to .docx and drop it here.'
        ));
      }

      if (ext === 'docx') {
        const res = await convertDocxArrayBuffer(
          state.fileBuffer,
          name,
          state.sourceFont,
          state.targetFont,
          state.fontOverrides,
          state.outputWordFont,
          state.maps
        );
        state.fileResult = res;
        if (res.convertedCount === 0 && res.allFontsInDoc && res.allFontsInDoc.length > 0) {
          state.showFontInventory = true;
        }
      } else {
        const dec = new TextDecoder('utf-8');
        const rawText = dec.decode(new Uint8Array(state.fileBuffer));
        const res = convertTangutText(rawText, state.sourceFont, state.targetFont, state.maps);
        const baseName = name.replace(/\.[^.]+$/, '');
        const outExt = ['txt', 'md', 'csv', 'tsv', 'html', 'json'].includes(ext) ? ext : 'txt';
        const outputFilename = `${baseName}_tangut_${state.targetFont}.${outExt}`;
        const blob = new Blob([res.output], { type: 'text/plain;charset=utf-8' });
        const maxLen = 40000;
        state.fileResult = Object.assign({}, res, {
          output: res.output.length > maxLen ? res.output.slice(0, maxLen) : res.output,
          previewTruncated: res.output.length > maxLen,
          filename: name,
          outputFilename,
          blob,
          fileType: 'text',
        });
      }
    } catch (err) {
      state.error = err && err.message ? err.message : t('檔案轉換失敗', 'File conversion failed');
      state.fileResult = null;
    } finally {
      state.fileLoading = false;
      renderWorkspace();
    }
  }

  async function handleFileSelect(file) {
    if (!file) return;
    state.mode = 'file';
    state.selectedFile = file;
    state.fontOverrides = {};
    state.fileResult = null;
    state.showFontInventory = false;
    state.error = '';
    try {
      state.fileBuffer = await file.arrayBuffer();
      await processFileBuffer();
    } catch (err) {
      state.error = err && err.message ? err.message : t('無法讀取檔案', 'Failed to read file');
      renderWorkspace();
    }
  }

  function renderFileResultHtml() {
    const r = state.fileResult;
    if (!r) return '';
    const partBits = r.partStats && r.fileType === 'docx'
      ? [
          `${t('正文', 'Body')} ${r.partStats.body.toLocaleString()}`,
          r.partStats.footnotes > 0 ? `${t('腳註', 'Footnotes')} ${r.partStats.footnotes.toLocaleString()}` : '',
          r.partStats.endnotes > 0 ? `${t('尾註', 'Endnotes')} ${r.partStats.endnotes.toLocaleString()}` : '',
          r.partStats.headersFooters > 0 ? `${t('頁首頁尾', 'Headers/Footers')} ${r.partStats.headersFooters.toLocaleString()}` : '',
          r.partStats.comments > 0 ? `${t('批註', 'Comments')} ${r.partStats.comments.toLocaleString()}` : '',
        ].filter(Boolean).join(' / ')
      : '';

    const detFonts = r.detectedFontsInDoc ? Object.entries(r.detectedFontsInDoc) : [];
    const overrideCnt = Object.keys(state.fontOverrides).length;

    const invRows = (r.allFontsInDoc || []).map((f) => {
      const curVal = state.fontOverrides[f.name] || 'auto';
      const detLbl = f.detectedScheme ? schemeLabel(f.detectedScheme) : t('一般字體', 'Non-Tangut');
      return `
        <tr>
          <td style="font-weight:500;color:var(--text-primary);">
            ${esc(f.name)}
            ${f.locations && f.locations.length ? `<span class="micro-badge" style="margin-left:5px;">${esc(f.locations.join('・'))}</span>` : ''}
          </td>
          <td style="font-family:var(--font-mono);color:var(--text-muted);">${f.charCount.toLocaleString()}</td>
          <td style="font-family:var(--font-mono);color:${f.convertedCount > 0 ? '#34d399' : 'var(--text-muted)'};">${f.convertedCount.toLocaleString()}</td>
          <td style="font-size:11px;color:var(--text-secondary);">${esc(detLbl)}</td>
          <td class="txg" style="max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-muted);">${esc(f.sample || '—')}</td>
          <td>
            <select class="glass-select" style="padding:3px 7px;font-size:11px;" onchange="window.VyutpattiConv.setFontOverride('${esc(f.name).replace(/'/g, "\\'")}', this.value)">
              <option value="auto"${curVal === 'auto' ? ' selected' : ''}>${esc(t('自動', 'Auto'))}</option>
              <option value="jys"${curVal === 'jys' ? ' selected' : ''}>${esc(t('景永時', 'JYS'))}</option>
              <option value="tw_tangut"${curVal === 'tw_tangut' ? ' selected' : ''}>${esc(t('台灣 tangut', 'TW tangut'))}</option>
              <option value="tw_xmxh"${curVal === 'tw_xmxh' ? ' selected' : ''}>${esc(t('新明細黑', 'XMXH'))}</option>
              <option value="unicode"${curVal === 'unicode' ? ' selected' : ''}>Unicode</option>
              <option value="lid"${curVal === 'lid' ? ' selected' : ''}>L08</option>
              <option value="ignore"${curVal === 'ignore' ? ' selected' : ''}>${esc(t('忽略不轉', 'Ignore'))}</option>
            </select>
          </td>
        </tr>`;
    }).join('');

    return `
      <div class="glass-box" style="margin-top:14px;display:flex;flex-direction:column;gap:14px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div style="min-width:0;">
            <div style="font-size:14.5px;font-weight:600;color:var(--text-primary);display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              <span>${esc(r.outputFilename)}</span>
              <span class="micro-badge" style="color:${r.convertedCount > 0 ? '#34d399' : '#fbbf24'};">${esc(t('成功轉換 ' + r.convertedCount.toLocaleString() + ' 字', r.convertedCount.toLocaleString() + ' converted'))}</span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:4px;display:flex;flex-wrap:wrap;gap:8px;">
              <span>${esc(t('來源檔案：', 'Source: ') + r.filename)}</span>
              ${partBits ? `<span>· ${esc(partBits)}</span>` : ''}
              ${r.outputWordFont && r.fileType === 'docx' ? `<span>· ${esc(t('目標字體：', 'Target font: ') + r.outputWordFont)}</span>` : ''}
              ${detFonts.length ? `<span>· ${esc(t('偵測西夏字體：', 'Detected Tangut fonts: ') + detFonts.map(([n, c]) => `${n}(${c})`).join(', '))}</span>` : ''}
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="btn-glass primary" onclick="window.VyutpattiConv.downloadFile()">
              ↓ ${esc(r.fileType === 'docx' ? t('下載已轉換 Word (.docx)', 'Download Converted .docx') : t('下載已轉換檔案', 'Download Converted File'))}
            </button>
            <button type="button" class="btn-glass" onclick="window.VyutpattiConv.copyOutput(this)">${esc(t('複製預覽文字', 'Copy Preview'))}</button>
            <button type="button" class="btn-glass" onclick="window.VyutpattiConv.clearFile()">${esc(t('清空檔案', 'Clear'))}</button>
          </div>
        </div>

        ${r.allFontsInDoc && r.allFontsInDoc.length ? `
          <div style="border-top:1px solid var(--border-hairline);padding-top:12px;">
            <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
              <button type="button" class="mini-act ${state.showFontInventory ? 'is-active' : ''}" onclick="window.VyutpattiConv.toggleFontInventory()">
                ${esc(t('字體清單與手動覆寫（共 ' + r.allFontsInDoc.length + ' 種字體）', 'Document Font Inventory & Overrides (' + r.allFontsInDoc.length + ' fonts)'))} ${state.showFontInventory ? '▴' : '▾'}
              </button>
              ${overrideCnt > 0 ? `<button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiConv.resetFontOverrides()">${esc(t('重設手動覆寫 (' + overrideCnt + ')', 'Reset Overrides (' + overrideCnt + ')'))}</button>` : ''}
            </div>
            ${state.showFontInventory ? `
              <div class="table-scroll" style="margin-top:10px;">
                <table class="bench-table">
                  <thead>
                    <tr>
                      <th>${esc(t('字體名稱', 'Font Name'))}</th>
                      <th>${esc(t('字數', 'Chars'))}</th>
                      <th>${esc(t('已轉', 'Converted'))}</th>
                      <th>${esc(t('偵測結果', 'Detected'))}</th>
                      <th>${esc(t('樣本', 'Sample'))}</th>
                      <th>${esc(t('轉換方案', 'Scheme'))}</th>
                    </tr>
                  </thead>
                  <tbody>${invRows}</tbody>
                </table>
              </div>` : ''}
          </div>` : ''}

        <div>
          <div class="section-label" style="margin-bottom:6px;">
            <h3>${esc(t('轉換結果文字預覽', 'Converted Text Preview'))}${r.previewTruncated ? ` <span class="micro-badge">${esc(t('前 40,000 字預覽，下載檔為完整版', 'First 40,000 chars preview; download is full'))}</span>` : ''}</h3>
          </div>
          <textarea class="glass-textarea txg" readonly style="min-height:220px;">${esc(r.output || '')}</textarea>
        </div>
      </div>`;
  }

  function renderWorkspace() {
    const root = document.getElementById('conv-workspace');
    if (!root) return;

    const presetBtns = PRESETS.map((p) => {
      const act = state.sourceFont === p.src && state.targetFont === p.tgt;
      return `<button type="button" class="conv-preset-btn${act ? ' is-active' : ''}" onclick="window.VyutpattiConv.applyPreset('${p.src}','${p.tgt}')">${esc(t(p.zh, p.en))}</button>`;
    }).join('');

    const errHtml = state.error
      ? `<div class="conv-error-banner">⚠ ${esc(state.error)}</div>`
      : '';

    let bodyHtml = '';
    if (state.mode === 'text') {
      const dstLbl = schemeLabel(state.targetFont);
      bodyHtml = `
        <div class="conv-drop-banner" onclick="document.getElementById('conv-file-picker').click()">
          <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:240px;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="color:var(--accent);flex-shrink:0;"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M12 12v6"/><path d="m15 15-3-3-3 3"/></svg>
            <div>
              <strong style="color:var(--text-primary);">${esc(t('整份 Word (.docx) 西夏字體轉 Unicode？', 'Convert an entire Word (.docx) document to Unicode?'))}</strong>
              <span style="color:var(--text-secondary);margin-left:6px;">${esc(t('直接把檔案拖進此視窗任何位置，或點此選擇檔案（僅轉西夏字體、100% 保留原有中文排版與表格並輸出新 Word）。', 'Drag and drop a .docx or text file anywhere here, or click to select — converts only Tangut font runs while preserving 100% of Chinese layout, footnotes & tables.'))}</span>
            </div>
          </div>
          <span class="conv-drop-cta">${esc(t('點此上傳 Word / 檔案', 'Upload Word / File'))}</span>
        </div>

        <div class="two-col" style="margin-top:14px;">
          <div class="glass-box" style="display:flex;flex-direction:column;gap:10px;">
            <div class="section-label" style="min-height:26px;align-items:center;margin-bottom:0;">
              <h3>${esc(t('原始西夏文字（貼上或拖入檔案）', 'Original Tangut Text (Paste or Drop File)'))}</h3>
              <span style="display:inline-flex;gap:6px;align-items:center;">
                <button type="button" class="mini-act" onclick="window.VyutpattiConv.loadSample()">${esc(t('載入範例', 'Sample'))}</button>
                <button type="button" class="mini-act" onclick="window.VyutpattiConv.clearText()">${esc(t('清空', 'Clear'))}</button>
              </span>
            </div>
            <textarea id="conv-input" class="glass-textarea txg" style="min-height:280px;font-size:17px;" placeholder="${esc(t('貼上景永時（如 癅癆癇）、台灣 tangut（如 黟齕觟）、新明細黑、L08-1 編號，或 Unicode 西夏文（如 𘞗𘟇𘞼）…\n\n也可直接將 .docx / .txt / .md 檔案拖曳到此視窗進行整份文檔轉換。', 'Paste Jing Yongshi, Taiwan tangut, XMXH PUA, L08-1 IDs, or Unicode Tangut…\n\nYou can also drag & drop .docx / .txt / .md files anywhere here.'))}" oninput="window.VyutpattiConv.onTextInput(this.value)">${esc(state.inputText)}</textarea>
          </div>

          <div class="glass-box" style="display:flex;flex-direction:column;gap:10px;">
            <div class="section-label" style="min-height:26px;align-items:center;margin-bottom:0;">
              <h3>${esc(t('轉換結果（', 'Converted Output ('))}<span id="conv-dst-label">${esc(dstLbl)}</span>${esc(t('）', ')'))}</h3>
              <span style="display:inline-flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="mini-act" onclick="window.VyutpattiConv.copyOutput(this)">${esc(t('複製結果', 'Copy'))}</button>
                <button type="button" class="mini-act" onclick="window.VyutpattiConv.downloadTxt()">${esc(t('下載 .txt', 'Save .txt'))}</button>
                <button type="button" class="mini-act" style="color:var(--accent);" onclick="window.VyutpattiConv.toLexicon()">${esc(t('送往辭書查詢 →', 'Lexicon →'))}</button>
              </span>
            </div>
            <textarea id="conv-output" class="glass-textarea txg" style="min-height:280px;font-size:18px;" readonly placeholder="${esc(t('轉換後的西夏文將即時顯示於此…', 'Converted Tangut text appears here immediately…'))}">${esc(state.textResult ? state.textResult.output : '')}</textarea>
            <div id="conv-text-stats" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;min-height:22px;"></div>
          </div>
        </div>`;
    } else {
      const fontBtns = WORD_UNICODE_FONTS.map((f) => {
        const act = state.outputWordFont === f.value;
        return `<button type="button" class="conv-preset-btn${act ? ' is-active' : ''}" onclick="window.VyutpattiConv.setOutputWordFont('${f.value}')">${esc(t(f.zh, f.en))}</button>`;
      }).join('');

      bodyHtml = `
        ${state.targetFont === 'unicode' ? `
          <div class="glass-box" style="margin-bottom:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <div style="font-size:12.5px;font-weight:600;color:var(--text-primary);">${esc(t('輸出 Word (.docx) 內嵌西夏 Unicode 字體名稱', 'Target Unicode Font Name in Output Word (.docx)'))}</div>
              <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${esc(t('已轉換為 Unicode 的西夏文字段將自動套用此字體名稱，以確保在 Microsoft Word 立即正確顯示（不影響原本中英文字體）。', 'Applied automatically to converted Tangut runs in .docx without altering existing Chinese/Latin fonts.'))}</div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">${fontBtns}</div>
          </div>` : ''}

        <div class="conv-dropzone" onclick="document.getElementById('conv-file-picker').click()">
          <div class="conv-dropzone-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M12 12v6"/><path d="m15 15-3-3-3 3"/></svg>
          </div>
          <div style="font-size:14.5px;font-weight:600;color:var(--text-primary);">
            ${state.fileLoading
              ? esc(t('正在解析並轉換 ' + (state.selectedFile ? state.selectedFile.name : '檔案') + '…', 'Parsing & converting ' + (state.selectedFile ? state.selectedFile.name : 'file') + '…'))
              : state.selectedFile
                ? esc(t('目前檔案：' + state.selectedFile.name + '（點擊或拖入新檔案替換）', 'Current file: ' + state.selectedFile.name + ' (click or drop to replace)'))
                : esc(t('拖曳 Word (.docx)、Markdown 或文字檔至此處，或點擊選擇', 'Drag & drop Word (.docx), Markdown, or text file here, or click to select'))}
          </div>
          <div style="font-size:12px;color:var(--text-muted);max-width:740px;line-height:1.65;">
            ${esc(t('Word (.docx) 採用瀏覽器端 OOXML 樣式繼承與逐字體區塊辨識（涵蓋正文、表格、腳註、尾註、批註、頁首頁尾）：全程離線於瀏覽器記憶體完成、不上傳伺服器，僅轉換西夏字體，100% 保留原有排版與中英文正文，轉換後可直接下載新 Word 檔。（舊版二進位 .doc 或字體感知 PDF 請先另存 .docx 或使用本機版 Vyutpatti）', 'Word (.docx) runs 100% client-side in your browser with OOXML style inheritance across body, tables, footnotes, endnotes, headers/footers & comments — zero server upload, preserving 100% of original Chinese formatting and outputting a ready-to-open .docx.'))}
          </div>
        </div>

        ${renderFileResultHtml()}`;
    }

    root.innerHTML = `
      <input id="conv-file-picker" type="file" accept=".docx,.doc,.pdf,.txt,.md,.csv,.tsv,.html,.json" style="display:none;" onchange="window.VyutpattiConv.onFileInput(this)" />

      <!-- Desktop-Exact Header & Mode Tabs -->
      <div class="conv-header">
        <div>
          <div class="conv-eyebrow">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
            <span>TANGUT FONT CONVERTER · V1.5.1</span>
            <span style="opacity:0.4;">·</span>
            <span style="color:var(--text-muted);">${esc(t('0 TOKEN 瀏覽器離線轉換引擎', '0-TOKEN CLIENT-SIDE ENGINE'))}</span>
          </div>
          <h2 class="ws-title" style="margin:4px 0 4px;">${esc(t('西夏語字體轉換器', 'Tangut Font Converter'))}</h2>
          <p class="ws-sub" style="margin:0;">${esc(t('支援景永時（西夏字体）、台灣 tangut、新明細黑、李範文《夏漢字典》編號與 Unicode 標準西夏文互轉；支援整份 Word (.docx) 保留排版輸出新 Word，以及純文字檔案轉換。', 'Convert between Jing Yongshi (JYS), Taiwan tangut, XMXH (PUA), Li Fanwen L08 IDs, and Unicode Tangut — supports full layout-preserving Word (.docx) export right in your browser.'))}</p>
        </div>

        <div class="lang-seg" role="tablist" aria-label="Converter Mode">
          <button type="button" class="${state.mode === 'text' ? 'is-active' : ''}" onclick="window.VyutpattiConv.setMode('text')">T ${esc(t('貼上文字轉換', 'Text Converter'))}</button>
          <button type="button" class="${state.mode === 'file' ? 'is-active' : ''}" onclick="window.VyutpattiConv.setMode('file')">↥ ${esc(t('整份 Word / 檔案轉換輸出', 'Word (.docx) / File Convert'))}</button>
        </div>
      </div>

      <!-- Direction & Scheme Card -->
      <div class="glass-box conv-control-card">
        <div class="conv-scheme-row">
          <div class="conv-scheme-col">
            <label class="conv-field-lbl" for="conv-src">${esc(t('來源字體 / 編碼', 'Source Font / Encoding'))}</label>
            <select id="conv-src" class="glass-select" style="width:100%;" onchange="window.VyutpattiConv.setSourceFont(this.value)">
              ${renderSchemeOptions(state.sourceFont, true)}
            </select>
          </div>
          <button type="button" class="conv-swap-btn" onclick="window.VyutpattiConv.swap()" title="${esc(t('對調來源與目標字體', 'Swap source and target'))}">⇄</button>
          <div class="conv-scheme-col">
            <label class="conv-field-lbl" for="conv-dst">${esc(t('目標字體 / 編碼', 'Target Font / Encoding'))}</label>
            <select id="conv-dst" class="glass-select" style="width:100%;" onchange="window.VyutpattiConv.setTargetFont(this.value)">
              ${renderSchemeOptions(state.targetFont, false)}
            </select>
          </div>
        </div>

        <div class="conv-presets-row">
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
            <span style="font-size:11.5px;color:var(--text-muted);">${esc(t('常用預設：', 'Presets:'))}</span>
            ${presetBtns}
          </div>
          <button type="button" class="conv-upload-pill" onclick="document.getElementById('conv-file-picker').click()">
            ↥ ${esc(t('選擇 Word (.docx) / 文字檔整份轉 Unicode', 'Select Word (.docx) / File → Unicode'))}
          </button>
        </div>
      </div>

      ${errHtml}
      ${bodyHtml}`;

    if (state.mode === 'text') syncTextOutputDom();
  }

  function bindDropEvents() {
    const viewEl = document.getElementById('view-converter');
    if (!viewEl || viewEl.dataset.dropBound) return;
    viewEl.dataset.dropBound = '1';
    viewEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      viewEl.classList.add('is-dragging');
    });
    viewEl.addEventListener('dragleave', (e) => {
      if (e.target === viewEl) viewEl.classList.remove('is-dragging');
    });
    viewEl.addEventListener('drop', (e) => {
      e.preventDefault();
      viewEl.classList.remove('is-dragging');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) void handleFileSelect(f);
    });
  }

  async function init(presetText) {
    bindDropEvents();
    if (presetText !== undefined) {
      state.mode = 'text';
      state.inputText = String(presetText);
      if (state.sourceFont !== 'auto' && state.sourceFont !== 'unicode') {
        state.sourceFont = 'auto';
      }
    }
    renderWorkspace();
    try {
      await ensureMaps();
      if (state.mode === 'text') runTextConvert();
    } catch (err) {
      state.error = t('字體對照表載入失敗：', 'Failed to load font maps: ') + (err && err.message ? err.message : err);
      renderWorkspace();
    }
  }

  window.VyutpattiConv = {
    init,
    render: renderWorkspace,
    setMode(m) {
      state.mode = m === 'file' ? 'file' : 'text';
      state.error = '';
      renderWorkspace();
      if (state.mode === 'text') runTextConvert();
    },
    setSourceFont(val) {
      state.sourceFont = normalizeScheme(val);
      if (state.mode === 'file' && state.selectedFile) {
        void processFileBuffer();
      } else {
        renderWorkspace();
        runTextConvert();
      }
    },
    setTargetFont(val) {
      state.targetFont = normalizeScheme(val);
      if (state.mode === 'file' && state.selectedFile) {
        void processFileBuffer();
      } else {
        renderWorkspace();
        runTextConvert();
      }
    },
    applyPreset(src, tgt) {
      state.sourceFont = normalizeScheme(src);
      state.targetFont = normalizeScheme(tgt);
      if (state.mode === 'file' && state.selectedFile) {
        void processFileBuffer();
      } else {
        renderWorkspace();
        runTextConvert();
      }
    },
    swap() {
      const resolvedSrc =
        state.sourceFont === 'auto'
          ? (state.textResult && state.textResult.detectedSource) || (state.fileResult && state.fileResult.detectedSource) || 'jys'
          : state.sourceFont;
      if (resolvedSrc === state.targetFont) return;
      const oldTgt = state.targetFont;
      state.sourceFont = oldTgt;
      state.targetFont = resolvedSrc;
      if (state.mode === 'text' && state.textResult && state.textResult.output) {
        state.inputText = state.textResult.output;
      }
      if (state.mode === 'file' && state.selectedFile) {
        state.fontOverrides = {};
        void processFileBuffer();
      } else {
        renderWorkspace();
        runTextConvert();
      }
    },
    onTextInput(val) {
      state.inputText = val;
      runTextConvert();
    },
    loadSample() {
      state.mode = 'text';
      state.sourceFont = 'auto';
      state.targetFont = 'unicode';
      state.inputText = 'L08-0001 L08-0002 L08-0003 L08-0004';
      renderWorkspace();
      runTextConvert();
    },
    clearText() {
      state.inputText = '';
      state.textResult = null;
      renderWorkspace();
    },
    onFileInput(inp) {
      const f = inp && inp.files && inp.files[0];
      if (f) void handleFileSelect(f);
      if (inp) inp.value = '';
    },
    setOutputWordFont(fontName) {
      state.outputWordFont = fontName;
      try { window.localStorage.setItem(WORD_FONT_STORAGE_KEY, fontName); } catch (_) {}
      if (state.selectedFile) void processFileBuffer();
      else renderWorkspace();
    },
    setFontOverride(fontName, scheme) {
      if (scheme === 'auto') delete state.fontOverrides[fontName];
      else state.fontOverrides[fontName] = scheme;
      if (state.selectedFile) void processFileBuffer();
    },
    resetFontOverrides() {
      state.fontOverrides = {};
      if (state.selectedFile) void processFileBuffer();
    },
    toggleFontInventory() {
      state.showFontInventory = !state.showFontInventory;
      renderWorkspace();
    },
    clearFile() {
      state.selectedFile = null;
      state.fileBuffer = null;
      state.fileResult = null;
      state.fontOverrides = {};
      state.showFontInventory = false;
      state.error = '';
      renderWorkspace();
    },
    downloadFile() {
      const r = state.fileResult;
      if (!r || !r.blob) return;
      const url = URL.createObjectURL(r.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = r.outputFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    downloadTxt() {
      const txt = state.mode === 'text' ? (state.textResult ? state.textResult.output : '') : (state.fileResult ? state.fileResult.output : '');
      if (!txt) return;
      const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vyutpatti-converted-${state.targetFont}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    copyOutput(btn) {
      const txt = state.mode === 'text' ? (state.textResult ? state.textResult.output : '') : (state.fileResult ? state.fileResult.output : '');
      if (txt && window.VyutpattiWeb) window.VyutpattiWeb.copy(txt, btn);
    },
    toLexicon() {
      const txt = state.mode === 'text' ? (state.textResult ? state.textResult.output : '') : (state.fileResult ? state.fileResult.output : '');
      if (txt && window.VyutpattiWeb) window.VyutpattiWeb.lookup(txt.trim());
    },
    // Expose low-level helpers for automated testing
    _test: { convertTangutText, convertDocxArrayBuffer, buildZipBlob, parseZipArchive, ensureMaps },
  };
})();
