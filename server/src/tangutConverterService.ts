import { execFile } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { extractText, getDocumentProxy } from 'unpdf';
import { execNeedsShell, findExecutable } from './platformUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type TangutFontScheme =
  | 'auto'
  | 'unicode'
  | 'jys'
  | 'tw_tangut'
  | 'tw_xmxh'
  | 'lid';

export type FontOverrideScheme = Exclude<TangutFontScheme, 'auto'> | 'ignore';

export interface DocFontInventoryItem {
  name: string;
  runCount: number;
  charCount: number;
  convertedCount: number;
  detectedScheme: Exclude<TangutFontScheme, 'auto'> | null;
  appliedScheme: FontOverrideScheme | null;
  sample: string;
  locations?: string[];
}

export interface DocxPartStats {
  body: number;
  footnotes: number;
  endnotes: number;
  headersFooters: number;
  comments: number;
}

export interface FileConvertOptions {
  fontOverrides?: Record<string, FontOverrideScheme>;
  outputWordFont?: string;
}

interface FontMapsData {
  version: string;
  source: string;
  counts: Record<string, number>;
  jysToUni: Record<string, string>;
  uniToJys: Record<string, string>;
  twTangutToUni: Record<string, string>;
  uniToTwTangut: Record<string, string>;
  twXmxhToUni: Record<string, string>;
  uniToTwXmxh: Record<string, string>;
  lidToUni: Record<string, string>;
  uniToLid: Record<string, string>;
}

export interface TextConvertResult {
  output: string;
  convertedCount: number;
  unchangedCount: number;
  unmappedChars: string[];
  detectedSource: Exclude<TangutFontScheme, 'auto'>;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
}

export interface FileConvertResult extends TextConvertResult {
  filename: string;
  outputFilename: string;
  outputMime: string;
  outputBase64: string;
  fileType: 'docx' | 'pdf' | 'text';
  detectedFontsInDoc?: Record<string, number>;
  allFontsInDoc?: DocFontInventoryItem[];
  partStats?: DocxPartStats;
  outputWordFont?: string;
  pageCount?: number;
  previewTruncated?: boolean;
  convertedFromLegacyDoc?: boolean;
}

let cachedMaps: FontMapsData | null = null;

function resolveFontMapsPath(): string {
  const candidates = [
    path.resolve(__dirname, '../philology/data/tangut/font_maps.json'),
    path.resolve(__dirname, '../../philology/data/tangut/font_maps.json'),
    path.resolve(process.cwd(), 'server/philology/data/tangut/font_maps.json'),
    path.resolve(process.cwd(), 'philology/data/tangut/font_maps.json'),
    path.resolve(__dirname, '../../docs/webdata/font_maps.json'),
    path.resolve(process.cwd(), 'docs/webdata/font_maps.json'),
    path.resolve(process.cwd(), '../docs/webdata/font_maps.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('找不到西夏字體對照表 font_maps.json');
}

export function loadFontMaps(): FontMapsData {
  if (cachedMaps) return cachedMaps;
  const raw = fs.readFileSync(resolveFontMapsPath(), 'utf-8');
  cachedMaps = JSON.parse(raw) as FontMapsData;
  return cachedMaps;
}

export function getTangutConverterMeta() {
  const maps = loadFontMaps();
  return {
    version: maps.version,
    source: maps.source,
    counts: maps.counts,
    schemes: [
      { id: 'auto', label: '自動偵測 (Auto)', desc: 'Word / PDF 依字體名稱精準辨識不誤傷中文；純文字依編碼特徵自動判斷' },
      { id: 'unicode', label: 'Unicode 標準西夏文 (Tangut N4694 / Noto Serif Tangut)', desc: 'U+17000–U+18D7F 標準 Unicode 碼位' },
      { id: 'jys', label: '景永時西夏字體 (西夏字体 / 西夏古籍字库)', desc: '常見中國大陸西夏學論文與 Word 整理稿字體' },
      { id: 'tw_tangut', label: '台灣 tangut 字體 (TW)', desc: '常見台灣學界與早期西夏語料庫之 CJK 映射字體' },
      { id: 'tw_xmxh', label: '台灣新明細黑西夏字體 (TW PUA)', desc: '使用私用區 (PUA) 碼位映射之新明細黑西夏字體' },
      { id: 'lid', label: '李範文《夏漢字典》編號 (L08-xxxx)', desc: '《夏漢字典》2008 年版檢字序號（如 L08-1）' },
    ],
  };
}

function isUnicodeTangutChar(cp: number): boolean {
  return (cp >= 0x17000 && cp <= 0x18aff) || (cp >= 0x18d00 && cp <= 0x18d7f);
}

function isPuaChar(cp: number): boolean {
  return cp >= 0xe000 && cp <= 0xf8ff;
}

/**
 * Detect likely source font scheme for plain text.
 */
export function detectTextTangutScheme(text: string): Exclude<TangutFontScheme, 'auto'> {
  if (/L08-\d{1,4}/i.test(text)) return 'lid';
  let uniCount = 0;
  let puaCount = 0;
  let jysHit = 0;
  let twHit = 0;
  const maps = loadFontMaps();

  const chars = Array.from(text);
  const sampleLimit = Math.min(chars.length, 600);
  for (let i = 0; i < sampleLimit; i++) {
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

/**
 * Normalize a font name (strip PDF 6-letter subset prefix like ABCDEF+ and whitespace).
 */
export function normalizeFontName(fontName: string): string {
  return fontName.replace(/^[A-Z]{6}\+/, '').trim();
}

/**
 * Identify font scheme from Word OOXML w:rFonts or PDF embedded font names.
 */
export function classifyDocxFontName(fontName: string): Exclude<TangutFontScheme, 'auto'> | null {
  const f = normalizeFontName(fontName);
  if (!f) return null;
  const low = f.toLowerCase();

  // 1. Unicode Tangut fonts (must be checked BEFORE generic 西夏 / tangut rules)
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

  // 2. Taiwan XMXH (PUA)
  if (f.includes('新明細黑') || f.includes('新明细黑') || low.includes('xmxh')) {
    return 'tw_xmxh';
  }

  // 3. Taiwan tangut font (explicit TW markers or exact legacy "tangut" font name)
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

  // 4. Jing Yongshi / Mainland legacy Xixia fonts (西夏字体, 西夏古籍字库, XXZT, xixia, etc.)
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

function mapUnicodeToTarget(
  uniChar: string,
  targetFont: Exclude<TangutFontScheme, 'auto'>,
  maps: FontMapsData
): string | null {
  switch (targetFont) {
    case 'unicode':
      return uniChar;
    case 'jys':
      return maps.uniToJys[uniChar] ?? null;
    case 'tw_tangut':
      return maps.uniToTwTangut[uniChar] ?? null;
    case 'tw_xmxh':
      return maps.uniToTwXmxh[uniChar] ?? null;
    case 'lid':
      return maps.uniToLid[uniChar] ?? null;
  }
}

export function convertTangutText(
  text: string,
  sourceFont: TangutFontScheme = 'auto',
  targetFont: Exclude<TangutFontScheme, 'auto'> = 'unicode'
): TextConvertResult {
  const maps = loadFontMaps();
  const resolvedSource: Exclude<TangutFontScheme, 'auto'> =
    sourceFont === 'auto' ? detectTextTangutScheme(text) : sourceFont;

  let convertedCount = 0;
  let unchangedCount = 0;
  const unmappedSet = new Set<string>();

  if (resolvedSource === targetFont) {
    return {
      output: text,
      convertedCount: 0,
      unchangedCount: Array.from(text).length,
      unmappedChars: [],
      detectedSource: resolvedSource,
      sourceFont,
      targetFont,
    };
  }

  // Case 1: Source is L08-xxxx IDs
  if (resolvedSource === 'lid') {
    const output = text.replace(/L08-(\d{1,4})/gi, (full, num) => {
      const key = `L08-${parseInt(num, 10)}`;
      const uni = maps.lidToUni[key];
      if (!uni) {
        unmappedSet.add(full);
        unchangedCount++;
        return full;
      }
      const mapped = mapUnicodeToTarget(uni, targetFont, maps);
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
      sourceFont,
      targetFont,
    };
  }

  // Case 2: Character-by-character conversion
  const chars = Array.from(text);
  const outParts: string[] = [];
  let prevWasLid = false;

  for (const ch of chars) {
    const cp = ch.codePointAt(0) || 0;
    let uni: string | null = null;

    if (resolvedSource === 'unicode') {
      if (isUnicodeTangutChar(cp)) {
        uni = ch;
      }
    } else if (resolvedSource === 'jys') {
      uni = maps.jysToUni[ch] ?? null;
    } else if (resolvedSource === 'tw_tangut') {
      uni = maps.twTangutToUni[ch] ?? null;
    } else if (resolvedSource === 'tw_xmxh') {
      uni = maps.twXmxhToUni[ch] ?? null;
    }

    if (uni) {
      const mapped = mapUnicodeToTarget(uni, targetFont, maps);
      if (mapped) {
        if (targetFont === 'lid' && prevWasLid) {
          outParts.push(' ');
        }
        outParts.push(mapped);
        prevWasLid = targetFont === 'lid';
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
    sourceFont,
    targetFont,
  };
}

function decodeXmlEntities(str: string): string {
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

function encodeXmlEntities(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function targetFontWordName(
  targetFont: Exclude<TangutFontScheme, 'auto'>,
  customWordFont?: string
): string {
  const trimmed = (customWordFont || '').trim();
  if (trimmed && targetFont === 'unicode') {
    return trimmed.replace(/["<>]/g, '');
  }
  switch (targetFont) {
    case 'unicode':
      return 'Tangut N4694';
    case 'jys':
      return '西夏字体';
    case 'tw_tangut':
      return 'tangut';
    case 'tw_xmxh':
      return '新明細黑體';
    case 'lid':
      return 'Times New Roman';
  }
}

interface FontSlots {
  eastAsia?: string;
  hAnsi?: string;
  ascii?: string;
  cs?: string;
}

interface WordStyleInfo {
  styleId: string;
  basedOn?: string;
  link?: string;
  fonts: FontSlots;
}

interface WordStylesContext {
  styles: Map<string, WordStyleInfo>;
  docDefaults: FontSlots;
  defaultParagraphStyleId?: string;
  defaultCharStyleId?: string;
  fontAliases: Map<string, string[]>;
}

function extractFontSlotsFromTag(xmlFragment: string): FontSlots {
  const m = xmlFragment.match(/<w:rFonts\b[^>]*>/);
  if (!m) return {};
  const tag = m[0];
  const slots: FontSlots = {};
  const ea = tag.match(/\bw:eastAsia=["']([^"']+)["']/);
  const ha = tag.match(/\bw:hAnsi=["']([^"']+)["']/);
  const ac = tag.match(/\bw:ascii=["']([^"']+)["']/);
  const cs = tag.match(/\bw:cs=["']([^"']+)["']/);
  if (ea?.[1]) slots.eastAsia = decodeXmlEntities(ea[1]);
  if (ha?.[1]) slots.hAnsi = decodeXmlEntities(ha[1]);
  if (ac?.[1]) slots.ascii = decodeXmlEntities(ac[1]);
  if (cs?.[1]) slots.cs = decodeXmlEntities(cs[1]);
  return slots;
}

function mergeFontSlots(...layers: Array<FontSlots | undefined>): FontSlots {
  const out: FontSlots = {};
  for (const layer of layers) {
    if (!layer) continue;
    if (!out.eastAsia && layer.eastAsia) out.eastAsia = layer.eastAsia;
    if (!out.hAnsi && layer.hAnsi) out.hAnsi = layer.hAnsi;
    if (!out.ascii && layer.ascii) out.ascii = layer.ascii;
    if (!out.cs && layer.cs) out.cs = layer.cs;
  }
  return out;
}

function fontSlotsToList(slots: FontSlots): string[] {
  const names: string[] = [];
  // Prioritize eastAsia first for CJK/Tangut runs, then hAnsi, ascii, cs
  for (const val of [slots.eastAsia, slots.hAnsi, slots.ascii, slots.cs]) {
    if (val && !names.includes(val)) {
      names.push(val);
    }
  }
  return names;
}

function parseFontTableAliases(fontTableXml: string | null): Map<string, string[]> {
  const aliases = new Map<string, string[]>();
  if (!fontTableXml) return aliases;
  const fontRe = /<w:font\b[^>]*\bw:name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/w:font>/g;
  let fm: RegExpExecArray | null;
  while ((fm = fontRe.exec(fontTableXml)) !== null) {
    const name = normalizeFontName(decodeXmlEntities(fm[1]));
    const body = fm[2];
    const altMatch = body.match(/<w:altName\b[^>]*\bw:val=["']([^"']+)["']/);
    if (name && altMatch?.[1]) {
      const altList = decodeXmlEntities(altMatch[1])
        .split(/[,;]/)
        .map((s) => normalizeFontName(s))
        .filter(Boolean);
      if (altList.length > 0) {
        aliases.set(name, altList);
      }
    }
  }
  return aliases;
}

function parseWordStylesXml(
  stylesXml: string | null,
  fontTableXml: string | null = null
): WordStylesContext {
  const ctx: WordStylesContext = {
    styles: new Map(),
    docDefaults: {},
    fontAliases: parseFontTableAliases(fontTableXml),
  };
  if (!stylesXml) return ctx;

  const docDefMatch = stylesXml.match(/<w:docDefaults\b[^>]*>[\s\S]*?<\/w:docDefaults>/);
  if (docDefMatch) {
    const rPrDef = docDefMatch[0].match(/<w:rPrDefault\b[^>]*>[\s\S]*?<\/w:rPrDefault>/);
    if (rPrDef) {
      ctx.docDefaults = extractFontSlotsFromTag(rPrDef[0]);
    }
  }

  const styleRe = /<w:style\b([^>]*)>([\s\S]*?)<\/w:style>/g;
  let sm: RegExpExecArray | null;
  while ((sm = styleRe.exec(stylesXml)) !== null) {
    const attrs = sm[1];
    const body = sm[2];
    const idMatch = attrs.match(/\bw:styleId=["']([^"']+)["']/);
    if (!idMatch?.[1]) continue;
    const styleId = decodeXmlEntities(idMatch[1]);
    const typeMatch = attrs.match(/\bw:type=["']([^"']+)["']/);
    const isDefault = /\bw:default=["'](?:1|true)["']/i.test(attrs);
    if (isDefault && typeMatch?.[1] === 'paragraph') {
      ctx.defaultParagraphStyleId = styleId;
    } else if (isDefault && typeMatch?.[1] === 'character') {
      ctx.defaultCharStyleId = styleId;
    }

    const basedOnMatch = body.match(/<w:basedOn\b[^>]*\bw:val=["']([^"']+)["']/);
    const linkMatch = body.match(/<w:link\b[^>]*\bw:val=["']([^"']+)["']/);

    // A paragraph style (like FootnoteText) can contain BOTH <w:pPr><w:rPr>...</w:rPr></w:pPr>
    // AND a top-level <w:rPr>...</w:rPr>. Check the direct top-level <w:rPr> FIRST, then <w:pPr><w:rPr>.
    const bodyWithoutPPr = body.replace(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/g, '');
    const directRPrMatch = bodyWithoutPPr.match(/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/);
    const pPrRPrMatch = body.match(/<w:pPr\b[^>]*>[\s\S]*?<w:rPr\b[^>]*>([\s\S]*?)<\/w:rPr>[\s\S]*?<\/w:pPr>/);
    const styleFonts = mergeFontSlots(
      directRPrMatch ? extractFontSlotsFromTag(directRPrMatch[0]) : undefined,
      pPrRPrMatch ? extractFontSlotsFromTag(pPrRPrMatch[1]) : undefined
    );

    ctx.styles.set(styleId, {
      styleId,
      basedOn: basedOnMatch?.[1] ? decodeXmlEntities(basedOnMatch[1]) : undefined,
      link: linkMatch?.[1] ? decodeXmlEntities(linkMatch[1]) : undefined,
      fonts: styleFonts,
    });
  }

  return ctx;
}

function resolveStyleFonts(ctx: WordStylesContext, styleId: string | undefined): FontSlots {
  if (!styleId) return {};
  const layers: FontSlots[] = [];
  const visited = new Set<string>();
  const queue: string[] = [styleId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (visited.has(curr)) continue;
    visited.add(curr);
    const info = ctx.styles.get(curr);
    if (!info) continue;
    layers.push(info.fonts);
    if (info.link && !visited.has(info.link)) {
      queue.push(info.link);
    }
    if (info.basedOn && !visited.has(info.basedOn)) {
      queue.push(info.basedOn);
    }
  }
  return mergeFontSlots(...layers);
}

function extractDirectRPrSlice(runXml: string): { start: number; end: number; xml: string } | null {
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

function replaceRunFont(runXml: string, newFontName: string): string {
  const safeFont = newFontName.replace(/["<>]/g, '');
  const rFontsTag = `<w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}"/>`;

  const rPrSlice = extractDirectRPrSlice(runXml);
  if (rPrSlice) {
    const rPr = rPrSlice.xml;
    let updatedRPr: string;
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

function extractPlainTextFromWordXml(xml: string): string {
  const paras: string[] = [];
  const pRe = /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g;
  let pm: RegExpExecArray | null;
  while ((pm = pRe.exec(xml)) !== null) {
    const pXml = pm[0];
    let line = '';
    const tRe = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRe.exec(pXml)) !== null) {
      line += decodeXmlEntities(tm[1]);
    }
    if (line.trim()) {
      paras.push(line);
    }
  }
  return paras.join('\n');
}

/**
 * Find the end index (exclusive) of the matching closing tag for an opening tag at `startIdx`.
 * Correctly handles arbitrarily nested occurrences of the same tag (e.g. `<w:r>` inside `<w:txbxContent>`).
 */
function findBalancedElementEnd(xml: string, startIdx: number, tagName: string): number {
  const openEnd = xml.indexOf('>', startIdx);
  if (openEnd === -1) return -1;
  // Self-closing tag
  if (xml[openEnd - 1] === '/') return openEnd + 1;

  const tokenRe = new RegExp(`<(\\/?)${tagName}(?=[\\s/>])[^>]*>`, 'g');
  tokenRe.lastIndex = openEnd + 1;
  let depth = 1;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(xml)) !== null) {
    const full = m[0];
    const isClose = m[1] === '/';
    const isSelfClose = !isClose && full.endsWith('/>');
    if (isSelfClose) continue;
    if (isClose) {
      depth--;
      if (depth === 0) {
        return tokenRe.lastIndex;
      }
    } else {
      depth++;
    }
  }
  return -1;
}

/**
 * Extract direct paragraph-level font inheritance (from `<w:pPr>` immediately inside `<w:p>`).
 */
function extractParagraphInheritedFonts(pXml: string, stylesCtx: WordStylesContext): FontSlots {
  const openEnd = pXml.indexOf('>');
  if (openEnd === -1) return stylesCtx.docDefaults;
  const afterOpen = pXml.slice(openEnd + 1);
  // Direct <w:pPr> must appear before the first <w:r> or nested <w:p>
  const firstChildBreak = afterOpen.search(/<w:(?:r|p)(?=[\s/>])/);
  const head = firstChildBreak === -1 ? afterOpen : afterOpen.slice(0, firstChildBreak);
  const pPrMatch = head.match(/<w:pPr\b[^>]*>[\s\S]*?<\/w:pPr>/);

  let pDirectFonts: FontSlots = {};
  let pStyleId: string | undefined = stylesCtx.defaultParagraphStyleId;
  if (pPrMatch) {
    const pPr = pPrMatch[0];
    const pStyleMatch = pPr.match(/<w:pStyle\b[^>]*\bw:val=["']([^"']+)["']/);
    if (pStyleMatch?.[1]) {
      pStyleId = decodeXmlEntities(pStyleMatch[1]);
    }
    const pRPrMatch = pPr.match(/<w:rPr\b[^>]*>[\s\S]*?<\/w:rPr>/);
    if (pRPrMatch) {
      pDirectFonts = extractFontSlotsFromTag(pRPrMatch[0]);
    }
  }
  const pStyleFonts = resolveStyleFonts(stylesCtx, pStyleId);
  return mergeFontSlots(pDirectFonts, pStyleFonts, stylesCtx.docDefaults);
}

/**
 * Resolve effective fonts for a leaf `<w:r>` element (direct rFonts -> rStyle -> paragraph inherited -> docDefaults).
 */
function resolveLeafRunFonts(
  runXml: string,
  paraInheritedFonts: FontSlots,
  stylesCtx: WordStylesContext
): string[] {
  const rPrSlice = extractDirectRPrSlice(runXml);
  let directFonts: FontSlots = {};
  let rStyleId: string | undefined = stylesCtx.defaultCharStyleId;
  if (rPrSlice) {
    const rPr = rPrSlice.xml;
    directFonts = extractFontSlotsFromTag(rPr);
    const rStyleMatch = rPr.match(/<w:rStyle\b[^>]*\bw:val=["']([^"']+)["']/);
    if (rStyleMatch?.[1]) {
      rStyleId = decodeXmlEntities(rStyleMatch[1]);
    }
  }
  const rStyleFonts = resolveStyleFonts(stylesCtx, rStyleId);
  const merged = mergeFontSlots(directFonts, rStyleFonts, paraInheritedFonts, stylesCtx.docDefaults);
  return fontSlotsToList(merged);
}

/**
 * Safely walk `<w:p>` and `<w:r>` elements in OOXML (handling nested `<w:txbxContent>` / `<w:drawing>` / `<w:ruby>`),
 * invoking `onLeafRun(runXml, effectiveFonts)` on every leaf `<w:r>` element.
 */
function walkAndTransformWordXml(
  xml: string,
  stylesCtx: WordStylesContext,
  inheritedParaFonts: FontSlots,
  onLeafRun: (runXml: string, effectiveFonts: string[]) => string
): string {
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
    const tag = m[1]; // 'p' or 'r'
    const openTag = m[0];

    out += xml.slice(cursor, matchStart);

    // Self-closing <w:p/> or <w:r/>
    if (openTag.endsWith('/>')) {
      out += openTag;
      cursor = matchStart + openTag.length;
      continue;
    }

    const elemEnd = findBalancedElementEnd(xml, matchStart, `w:${tag}`);
    if (elemEnd === -1) {
      // Malformed/unbalanced fallback: leave untouched
      out += openTag;
      cursor = matchStart + openTag.length;
      continue;
    }

    const elemXml = xml.slice(matchStart, elemEnd);
    const closeTag = `</w:${tag}>`;
    const innerStart = openTag.length;
    const innerEnd = elemXml.length - closeTag.length;
    const innerXml = elemXml.slice(innerStart, innerEnd);

    if (tag === 'p') {
      const nextParaFonts = extractParagraphInheritedFonts(elemXml, stylesCtx);
      const transformedInner = walkAndTransformWordXml(innerXml, stylesCtx, nextParaFonts, onLeafRun);
      out += openTag + transformedInner + closeTag;
    } else {
      // tag === 'r'
      // Check if this <w:r> contains nested <w:r> or <w:p> (e.g. inside <w:drawing>/<w:txbxContent>/<w:ruby>)
      const hasNestedRunOrPara = /<w:(?:r|p)(?=[\s/>])/.test(innerXml);
      if (hasNestedRunOrPara) {
        const transformedInner = walkAndTransformWordXml(innerXml, stylesCtx, inheritedParaFonts, onLeafRun);
        out += openTag + transformedInner + closeTag;
      } else {
        const effectiveFonts = resolveLeafRunFonts(elemXml, inheritedParaFonts, stylesCtx);
        out += onLeafRun(elemXml, effectiveFonts);
      }
    }

    cursor = elemEnd;
  }

  return out;
}

interface FontInventoryAccumulator {
  name: string;
  runCount: number;
  charCount: number;
  convertedCount: number;
  detectedScheme: Exclude<TangutFontScheme, 'auto'> | null;
  appliedScheme: FontOverrideScheme | null;
  sample: string;
  locations: Set<string>;
}

function classifyFontWithAliases(
  fontName: string,
  fontAliases?: Map<string, string[]>
): Exclude<TangutFontScheme, 'auto'> | null {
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

function recordFontSample(
  map: Map<string, FontInventoryAccumulator>,
  fontName: string,
  plainText: string,
  appliedScheme: FontOverrideScheme | null,
  convertedCountDelta: number,
  locationLabel?: string,
  fontAliases?: Map<string, string[]>
) {
  const cleanName = normalizeFontName(fontName) || '(未指定字體)';
  const nonWsChars = Array.from(plainText.replace(/\s+/g, '')).length;
  if (nonWsChars === 0 && convertedCountDelta === 0) return;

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
      locations: new Set<string>(),
    };
    map.set(cleanName, entry);
  }
  entry.runCount += 1;
  entry.charCount += nonWsChars;
  entry.convertedCount += convertedCountDelta;
  if (locationLabel) {
    entry.locations.add(locationLabel);
  }
  if (appliedScheme) {
    entry.appliedScheme = appliedScheme;
  }
  if (entry.sample.length < 28) {
    const cleanSample = plainText.replace(/\s+/g, ' ').trim();
    if (cleanSample) {
      entry.sample = (entry.sample ? `${entry.sample} ` : '') + cleanSample;
      if (entry.sample.length > 28) {
        entry.sample = entry.sample.slice(0, 28) + '…';
      }
    }
  }
}

function resolveRunSchemeFromFonts(params: {
  fonts: string[];
  rawText: string;
  sourceFont: TangutFontScheme;
  targetFont: Exclude<TangutFontScheme, 'auto'>;
  hasExplicitLegacyFont: boolean;
  fontOverrides?: Record<string, FontOverrideScheme>;
  maps: FontMapsData;
  fontAliases?: Map<string, string[]>;
}): {
  primaryFont: string;
  effectiveSource: Exclude<TangutFontScheme, 'auto'> | null;
  overrideApplied: FontOverrideScheme | null;
} {
  const { fonts, rawText, sourceFont, targetFont, hasExplicitLegacyFont, fontOverrides, maps, fontAliases } = params;
  const normalizedFonts = fonts.map((f) => normalizeFontName(f)).filter(Boolean);
  const primaryFont = normalizedFonts[0] || '(未指定字體)';

  // 1. Explicit per-font overrides always win
  if (fontOverrides) {
    for (const fn of normalizedFonts) {
      const ov = fontOverrides[fn];
      if (ov) {
        return {
          primaryFont: fn,
          effectiveSource: ov === 'ignore' ? null : ov,
          overrideApplied: ov,
        };
      }
    }
    if (normalizedFonts.length === 0 && fontOverrides['(未指定字體)']) {
      const ov = fontOverrides['(未指定字體)'];
      return {
        primaryFont: '(未指定字體)',
        effectiveSource: ov === 'ignore' ? null : ov,
        overrideApplied: ov,
      };
    }
  }

  // 2. Match any font against known Tangut font classifier (incl. fontTable altName aliases).
  // CRITICAL: Do NOT let an inherited/adjacent Unicode Tangut font short-circuit a legacy Tangut font
  // when the run's characters are legacy codepoints (not U+17000.. Unicode Tangut)!
  const rawChars = Array.from(rawText);
  const hasUnicodeTangutChars = rawChars.some((c) => isUnicodeTangutChar(c.codePointAt(0) || 0));
  let matchedFont: string | null = null;
  let runScheme: Exclude<TangutFontScheme, 'auto'> | null = null;
  let fallbackUnicodeFont: string | null = null;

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
  let effectiveSource: Exclude<TangutFontScheme, 'auto'> | null = null;

  if (sourceFont === 'auto') {
    if (runScheme) {
      effectiveSource = runScheme;
    } else if (rawText) {
      if (hasUnicodeTangutChars) {
        effectiveSource = 'unicode';
      } else if (rawChars.some((c) => isPuaChar(c.codePointAt(0) || 0) && Boolean(maps.twXmxhToUni[c]))) {
        effectiveSource = 'tw_xmxh';
      } else if (targetFont !== 'lid' && /L08-\d{1,4}/i.test(rawText)) {
        effectiveSource = 'lid';
      }
    }
  } else if (sourceFont === 'unicode' || sourceFont === 'lid') {
    effectiveSource = sourceFont;
  } else {
    // User explicitly chose jys / tw_tangut / tw_xmxh:
    // If the document has recognizable legacy Tangut font tags, only touch matching legacy runs so normal Chinese text stays intact!
    if (hasExplicitLegacyFont) {
      if (runScheme === sourceFont) {
        effectiveSource = sourceFont;
      } else if (
        sourceFont === 'tw_xmxh' &&
        rawChars.some((c) => isPuaChar(c.codePointAt(0) || 0) && Boolean(maps.twXmxhToUni[c]))
      ) {
        effectiveSource = 'tw_xmxh';
      }
    } else {
      effectiveSource = sourceFont;
    }
  }

  return {
    primaryFont: displayFont,
    effectiveSource,
    overrideApplied: effectiveSource,
  };
}

function finalizeFontInventory(map: Map<string, FontInventoryAccumulator>): DocFontInventoryItem[] {
  return Array.from(map.values())
    .map((item) => ({
      name: item.name,
      runCount: item.runCount,
      charCount: item.charCount,
      convertedCount: item.convertedCount,
      detectedScheme: item.detectedScheme,
      appliedScheme: item.appliedScheme,
      sample: item.sample,
      locations: item.locations.size > 0 ? Array.from(item.locations) : undefined,
    }))
    .toSorted((a, b) => {
      // Sort converted / detected Tangut fonts first, then by charCount descending
      const aPriority = (a.convertedCount > 0 ? 4 : 0) + (a.detectedScheme ? 2 : 0) + (a.appliedScheme && a.appliedScheme !== 'ignore' ? 1 : 0);
      const bPriority = (b.convertedCount > 0 ? 4 : 0) + (b.detectedScheme ? 2 : 0) + (b.appliedScheme && b.appliedScheme !== 'ignore' ? 1 : 0);
      if (aPriority !== bPriority) return bPriority - aPriority;
      return b.charCount - a.charCount;
    });
}

async function convertLegacyDocToDocxBuffer(buffer: Buffer): Promise<Buffer> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vyutpatti_tangut_doc_'));
  const inputPath = path.join(tmpDir, 'input.doc');
  const outputPath = path.join(tmpDir, 'input.docx');
  fs.writeFileSync(inputPath, buffer);

  const cleanup = () => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  };

  try {
    // Prefer LibreOffice soffice (preserves OOXML fonts, footnotes, and tables accurately)
    const sofficeBin = findExecutable(
      ['soffice', 'libreoffice'],
      process.platform === 'win32'
        ? [
            'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
            'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
          ]
        : process.platform === 'darwin'
          ? ['/Applications/LibreOffice.app/Contents/MacOS/soffice', '/usr/local/bin/soffice', '/opt/homebrew/bin/soffice']
          : ['/usr/bin/soffice', '/usr/bin/libreoffice']
    );

    if (sofficeBin) {
      await new Promise<void>((resolve, reject) => {
        execFile(
          sofficeBin,
          ['--headless', '--convert-to', 'docx', '--outdir', tmpDir, inputPath],
          { maxBuffer: 25 * 1024 * 1024, timeout: 45_000, shell: execNeedsShell(sofficeBin) },
          (err) => (err ? reject(err) : resolve())
        );
      });
      if (fs.existsSync(outputPath)) {
        return fs.readFileSync(outputPath);
      }
    }

    // macOS fallback: built-in textutil
    if (process.platform === 'darwin' && fs.existsSync('/usr/bin/textutil')) {
      await new Promise<void>((resolve, reject) => {
        execFile(
          '/usr/bin/textutil',
          ['-convert', 'docx', inputPath, '-output', outputPath],
          { maxBuffer: 25 * 1024 * 1024, timeout: 45_000 },
          (err) => (err ? reject(err) : resolve())
        );
      });
      if (fs.existsSync(outputPath)) {
        return fs.readFileSync(outputPath);
      }
    }

    throw new Error('舊版 .doc 轉換為 .docx 失敗，請在 Word 中先「另存為 .docx」後再拖入轉換。');
  } finally {
    cleanup();
  }
}

function classifyWordXmlPart(xmlPath: string): {
  bucket: keyof DocxPartStats;
  label: string;
} {
  const low = xmlPath.toLowerCase();
  if (low.includes('footnote')) return { bucket: 'footnotes', label: '腳註' };
  if (low.includes('endnote')) return { bucket: 'endnotes', label: '尾註' };
  if (low.includes('comment')) return { bucket: 'comments', label: '批註' };
  if (low.includes('header') || low.includes('footer')) return { bucket: 'headersFooters', label: '頁首頁尾' };
  return { bucket: 'body', label: '正文' };
}

function decodeWordSymChar(hexCode: string): string | null {
  const cp = parseInt(hexCode.trim(), 16);
  if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return null;
  return String.fromCodePoint(cp);
}

async function convertDocxBuffer(
  buffer: Buffer,
  filename: string,
  sourceFont: TangutFontScheme,
  targetFont: Exclude<TangutFontScheme, 'auto'>,
  options: FileConvertOptions = {},
  convertedFromLegacyDoc = false
): Promise<FileConvertResult> {
  const maps = loadFontMaps();
  const zip = await JSZip.loadAsync(buffer);
  const xmlPaths = Object.keys(zip.files).filter(
    (name) =>
      /^word\/(?:document|footnotes|endnotes|comments|header|footer)\d*\.xml$/i.test(name) ||
      /^word\/glossary\/document\.xml$/i.test(name)
  );

  const stylesFile = zip.file('word/styles.xml');
  const stylesXml = stylesFile ? await stylesFile.async('string') : null;
  const fontTableFile = zip.file('word/fontTable.xml');
  const fontTableXml = fontTableFile ? await fontTableFile.async('string') : null;
  const stylesCtx = parseWordStylesXml(stylesXml, fontTableXml);

  let totalConverted = 0;
  let totalUnchanged = 0;
  const unmappedSet = new Set<string>();
  const detectedFontsInDoc: Record<string, number> = {};
  const fontInventory = new Map<string, FontInventoryAccumulator>();
  const schemeHits: Record<string, number> = {};
  const partStats: DocxPartStats = {
    body: 0,
    footnotes: 0,
    endnotes: 0,
    headersFooters: 0,
    comments: 0,
  };
  const newFontName = targetFontWordName(targetFont, options.outputWordFont);

  // First pass: check whether the document explicitly uses recognizable legacy Tangut font names
  // across body, footnotes, endnotes, comments, headers/footers, styles, fontTable aliases & <w:sym>
  let hasExplicitLegacyFont = false;
  const xmlCache = new Map<string, string>();
  for (const xmlPath of xmlPaths) {
    const file = zip.file(xmlPath);
    if (!file) continue;
    const xml = await file.async('string');
    xmlCache.set(xmlPath, xml);

    walkAndTransformWordXml(xml, stylesCtx, stylesCtx.docDefaults, (runXml, effectiveFonts) => {
      const fontsToInspect = [...effectiveFonts];
      const symFontRe = /<w:sym\b[^>]*\bw:font=["']([^"']+)["'][^>]*\/>/g;
      let sm: RegExpExecArray | null;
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
  const footnotesPreviews: string[] = [];
  const endnotesPreviews: string[] = [];

  // Second pass: convert XML runs accurately across body, footnotes, endnotes, comments & headers/footers
  for (const xmlPath of xmlPaths) {
    const xml = xmlCache.get(xmlPath);
    if (!xml) continue;
    const partInfo = classifyWordXmlPart(xmlPath);

    const convertedXml = walkAndTransformWordXml(
      xml,
      stylesCtx,
      stylesCtx.docDefaults,
      (runXml, effectiveFonts) => {
        // Gather both <w:t> text and any <w:sym w:font="..." w:char="..."/> symbols in this run
        const symFonts: string[] = [];
        const symChars: string[] = [];
        const symInspectRe = /<w:sym\b([^>]*)\/>/g;
        let sm: RegExpExecArray | null;
        while ((sm = symInspectRe.exec(runXml)) !== null) {
          const attrs = sm[1];
          const sf = attrs.match(/\bw:font=["']([^"']+)["']/)?.[1];
          const sc = attrs.match(/\bw:char=["']([^"']+)["']/)?.[1];
          if (sf) symFonts.push(decodeXmlEntities(sf));
          if (sc) {
            const decoded = decodeWordSymChar(sc);
            if (decoded) symChars.push(decoded);
          }
        }

        const rawText =
          Array.from(runXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g))
            .map((m) => decodeXmlEntities(m[1]))
            .join('') + symChars.join('');

        const runFonts = symFonts.length > 0 ? [...symFonts, ...effectiveFonts] : effectiveFonts;

        const { primaryFont, effectiveSource, overrideApplied } = resolveRunSchemeFromFonts({
          fonts: runFonts,
          rawText,
          sourceFont,
          targetFont,
          hasExplicitLegacyFont,
          fontOverrides: options.fontOverrides,
          maps,
          fontAliases: stylesCtx.fontAliases,
        });

        if (!effectiveSource || effectiveSource === targetFont) {
          recordFontSample(
            fontInventory,
            primaryFont,
            rawText,
            overrideApplied,
            0,
            partInfo.label,
            stylesCtx.fontAliases
          );
          return runXml;
        }

        let runChanged = false;
        let runConvertedDelta = 0;

        let updatedRun = runXml.replace(
          /(<w:t\b[^>]*>)([\s\S]*?)(<\/w:t>)/g,
          (_full, openTag: string, body: string, closeTag: string) => {
            const plain = decodeXmlEntities(body);
            if (!plain) return _full;
            const res = convertTangutText(plain, effectiveSource, targetFont);
            if (res.convertedCount > 0) {
              runChanged = true;
              runConvertedDelta += res.convertedCount;
              totalConverted += res.convertedCount;
              partStats[partInfo.bucket] += res.convertedCount;
              totalUnchanged += res.unchangedCount;
              schemeHits[effectiveSource] = (schemeHits[effectiveSource] || 0) + res.convertedCount;
              for (const u of res.unmappedChars) unmappedSet.add(u);
              let safeOpenTag = openTag;
              if ((/^\s|\s$/.test(res.output)) && !/xml:space=/.test(safeOpenTag)) {
                safeOpenTag = safeOpenTag.replace('<w:t', '<w:t xml:space="preserve"');
              }
              return `${safeOpenTag}${encodeXmlEntities(res.output)}${closeTag}`;
            }
            totalUnchanged += res.unchangedCount;
            return _full;
          }
        );

        // Also convert <w:sym w:font="..." w:char="XXXX"/> symbols into <w:t>...</w:t>
        if (symChars.length > 0) {
          updatedRun = updatedRun.replace(/<w:sym\b([^>]*)\/>/g, (_full, attrs: string) => {
            const symFont = attrs.match(/\bw:font=["']([^"']+)["']/)?.[1];
            const symCharHex = attrs.match(/\bw:char=["']([^"']+)["']/)?.[1];
            if (!symCharHex) return _full;
            const decoded = decodeWordSymChar(symCharHex);
            if (!decoded) return _full;
            const symScheme =
              (symFont && resolveRunSchemeFromFonts({
                fonts: [decodeXmlEntities(symFont), ...effectiveFonts],
                rawText: decoded,
                sourceFont,
                targetFont,
                hasExplicitLegacyFont,
                fontOverrides: options.fontOverrides,
                maps,
                fontAliases: stylesCtx.fontAliases,
              }).effectiveSource) || effectiveSource;
            if (!symScheme || symScheme === targetFont) return _full;
            const res = convertTangutText(decoded, symScheme, targetFont);
            if (res.convertedCount > 0) {
              runChanged = true;
              runConvertedDelta += res.convertedCount;
              totalConverted += res.convertedCount;
              partStats[partInfo.bucket] += res.convertedCount;
              schemeHits[symScheme] = (schemeHits[symScheme] || 0) + res.convertedCount;
              return `<w:t>${encodeXmlEntities(res.output)}</w:t>`;
            }
            return _full;
          });
        }

        recordFontSample(
          fontInventory,
          primaryFont,
          rawText,
          overrideApplied,
          runConvertedDelta,
          partInfo.label,
          stylesCtx.fontAliases
        );

        if (runChanged) {
          return replaceRunFont(updatedRun, newFontName);
        }
        return updatedRun;
      }
    );

    zip.file(xmlPath, convertedXml);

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

  const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const baseName = filename.replace(/\.(?:docx|doc)$/i, '');
  const outputFilename = `${baseName}_tangut_${targetFont}.docx`;

  const previewSections: string[] = [];
  if (docPlainPreview) previewSections.push(docPlainPreview);
  if (footnotesPreviews.length > 0) {
    previewSections.push(`——— 腳註 (Footnotes) ———\n${footnotesPreviews.join('\n')}`);
  }
  if (endnotesPreviews.length > 0) {
    previewSections.push(`——— 尾註 (Endnotes) ———\n${endnotesPreviews.join('\n')}`);
  }
  const combinedPreview = previewSections.join('\n\n');
  const maxPreviewLen = 40000;
  const previewTruncated = combinedPreview.length > maxPreviewLen;
  const previewText = previewTruncated ? combinedPreview.slice(0, maxPreviewLen) : combinedPreview;

  let topDetected: Exclude<TangutFontScheme, 'auto'> =
    sourceFont === 'auto' ? 'jys' : sourceFont;
  let maxHits = -1;
  for (const [k, v] of Object.entries(schemeHits)) {
    if (v > maxHits) {
      maxHits = v;
      topDetected = k as Exclude<TangutFontScheme, 'auto'>;
    }
  }

  return {
    output: previewText,
    convertedCount: totalConverted,
    unchangedCount: totalUnchanged,
    unmappedChars: Array.from(unmappedSet).slice(0, 60),
    detectedSource: topDetected,
    sourceFont,
    targetFont,
    filename,
    outputFilename,
    outputMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    outputBase64: outBuf.toString('base64'),
    fileType: 'docx',
    detectedFontsInDoc,
    allFontsInDoc: finalizeFontInventory(fontInventory),
    partStats,
    outputWordFont: newFontName,
    previewTruncated,
    convertedFromLegacyDoc,
  };
}

interface PdfTextRun {
  str: string;
  fontName: string;
  hasEOL: boolean;
}

async function convertPdfBuffer(
  buffer: Buffer,
  filename: string,
  sourceFont: TangutFontScheme,
  targetFont: Exclude<TangutFontScheme, 'auto'>,
  options: FileConvertOptions = {}
): Promise<FileConvertResult> {
  const maps = loadFontMaps();
  const pageRuns: PdfTextRun[][] = [];
  let pageCount: number;

  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | null = null;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buffer));
    pageCount = pdf.numPages;

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      // Populate font objects inside page.commonObjs so embedded font names (e.g. ABCDEF+XXZT) are readable
      try {
        await page.getOperatorList();
      } catch {
        // continue with styles fallback if operator list fails
      }
      const textContent = await page.getTextContent();
      const styles = (textContent.styles || {}) as Record<string, { fontFamily?: string }>;
      const runs: PdfTextRun[] = [];

      for (const rawItem of textContent.items) {
        if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
        const internalFontId = rawItem.fontName || '';
        let resolvedFont = '';
        if (internalFontId) {
          try {
            if (page.commonObjs && page.commonObjs.has(internalFontId)) {
              const fontObj = page.commonObjs.get(internalFontId) as { name?: string } | undefined;
              if (fontObj?.name) {
                resolvedFont = normalizeFontName(fontObj.name);
              }
            }
          } catch {
            // ignore
          }
          if (!resolvedFont && styles[internalFontId]?.fontFamily) {
            resolvedFont = normalizeFontName(styles[internalFontId].fontFamily || '');
          }
          if (!resolvedFont) {
            resolvedFont = normalizeFontName(internalFontId);
          }
        }
        runs.push({
          str: rawItem.str,
          fontName: resolvedFont || '(PDF 預設字體)',
          hasEOL: Boolean(rawItem.hasEOL),
        });
      }
      pageRuns.push(runs);
    }
  } catch {
    // Fallback to plain unpdf extractText if low-level proxy fails
    const extracted = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || '')];
    pageCount = pages.length;
    const joined = pages.map((p, idx) => `=== 第 ${idx + 1} 頁 ===\n${p}`).join('\n\n');
    const res = convertTangutText(joined, sourceFont, targetFont);
    const outBuf = Buffer.from(res.output, 'utf-8');
    const baseName = filename.replace(/\.pdf$/i, '');
    const maxPreviewLen = 40000;
    return {
      ...res,
      output: res.output.length > maxPreviewLen ? res.output.slice(0, maxPreviewLen) : res.output,
      previewTruncated: res.output.length > maxPreviewLen,
      filename,
      outputFilename: `${baseName}_tangut_${targetFont}.txt`,
      outputMime: 'text/plain; charset=utf-8',
      outputBase64: outBuf.toString('base64'),
      fileType: 'pdf',
      pageCount,
    };
  } finally {
    try {
      const destroyable = pdf as unknown as { destroy?: () => Promise<void>; cleanup?: () => Promise<void> } | null;
      if (destroyable?.destroy) {
        await destroyable.destroy();
      } else if (destroyable?.cleanup) {
        await destroyable.cleanup();
      }
    } catch {
      // ignore
    }
  }

  // First pass: see if PDF contains recognizable legacy Tangut fonts
  let hasExplicitLegacyFont = false;
  const detectedFontsInDoc: Record<string, number> = {};
  for (const runs of pageRuns) {
    for (const run of runs) {
      const cls = classifyDocxFontName(run.fontName);
      if (cls && cls !== 'unicode') {
        hasExplicitLegacyFont = true;
        detectedFontsInDoc[run.fontName] = (detectedFontsInDoc[run.fontName] || 0) + 1;
      }
    }
  }

  const fontInventory = new Map<string, FontInventoryAccumulator>();
  let totalConverted = 0;
  let totalUnchanged = 0;
  const unmappedSet = new Set<string>();
  const schemeHits: Record<string, number> = {};
  const pageOutputs: string[] = [];

  for (let pIdx = 0; pIdx < pageRuns.length; pIdx++) {
    const runs = pageRuns[pIdx];
    const parts: string[] = [];
    for (const run of runs) {
      const { primaryFont, effectiveSource, overrideApplied } = resolveRunSchemeFromFonts({
        fonts: [run.fontName],
        rawText: run.str,
        sourceFont,
        targetFont,
        hasExplicitLegacyFont,
        fontOverrides: options.fontOverrides,
        maps,
      });

      if (effectiveSource && effectiveSource !== targetFont && run.str) {
        const res = convertTangutText(run.str, effectiveSource, targetFont);
        parts.push(res.output);
        totalConverted += res.convertedCount;
        totalUnchanged += res.unchangedCount;
        if (res.convertedCount > 0) {
          schemeHits[effectiveSource] = (schemeHits[effectiveSource] || 0) + res.convertedCount;
        }
        for (const u of res.unmappedChars) unmappedSet.add(u);
        recordFontSample(fontInventory, primaryFont, run.str, overrideApplied, res.convertedCount);
      } else {
        parts.push(run.str);
        totalUnchanged += Array.from(run.str).length;
        recordFontSample(fontInventory, primaryFont, run.str, overrideApplied, 0);
      }
      if (run.hasEOL) {
        parts.push('\n');
      }
    }
    pageOutputs.push(`=== 第 ${pIdx + 1} 頁 ===\n${parts.join('').trim()}`);
  }

  const fullText = pageOutputs.join('\n\n');
  const outBuf = Buffer.from(fullText, 'utf-8');
  const baseName = filename.replace(/\.pdf$/i, '');
  const maxPreviewLen = 40000;

  let topDetected: Exclude<TangutFontScheme, 'auto'> =
    sourceFont === 'auto' ? 'jys' : sourceFont;
  let maxHits = -1;
  for (const [k, v] of Object.entries(schemeHits)) {
    if (v > maxHits) {
      maxHits = v;
      topDetected = k as Exclude<TangutFontScheme, 'auto'>;
    }
  }

  return {
    output: fullText.length > maxPreviewLen ? fullText.slice(0, maxPreviewLen) : fullText,
    convertedCount: totalConverted,
    unchangedCount: totalUnchanged,
    unmappedChars: Array.from(unmappedSet).slice(0, 60),
    detectedSource: topDetected,
    sourceFont,
    targetFont,
    filename,
    outputFilename: `${baseName}_tangut_${targetFont}.txt`,
    outputMime: 'text/plain; charset=utf-8',
    outputBase64: outBuf.toString('base64'),
    fileType: 'pdf',
    detectedFontsInDoc,
    allFontsInDoc: finalizeFontInventory(fontInventory),
    pageCount,
    previewTruncated: fullText.length > maxPreviewLen,
  };
}

export async function convertTangutFile(
  buffer: Buffer,
  filename: string,
  sourceFont: TangutFontScheme = 'auto',
  targetFont: Exclude<TangutFontScheme, 'auto'> = 'unicode',
  options: FileConvertOptions = {}
): Promise<FileConvertResult> {
  const lower = filename.toLowerCase();

  if (lower.endsWith('.docx')) {
    return convertDocxBuffer(buffer, filename, sourceFont, targetFont, options, false);
  }

  if (lower.endsWith('.doc')) {
    const docxBuf = await convertLegacyDocToDocxBuffer(buffer);
    return convertDocxBuffer(docxBuf, filename, sourceFont, targetFont, options, true);
  }

  if (lower.endsWith('.pdf')) {
    return convertPdfBuffer(buffer, filename, sourceFont, targetFont, options);
  }

  // Plain text / markdown / csv / html
  const text = buffer.toString('utf-8');
  const res = convertTangutText(text, sourceFont, targetFont);
  const outBuf = Buffer.from(res.output, 'utf-8');
  const extMatch = filename.match(/(\.[a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1] : '.txt';
  const baseName = extMatch ? filename.slice(0, -ext.length) : filename;
  const maxPreviewLen = 40000;
  return {
    ...res,
    output: res.output.length > maxPreviewLen ? res.output.slice(0, maxPreviewLen) : res.output,
    previewTruncated: res.output.length > maxPreviewLen,
    filename,
    outputFilename: `${baseName}_tangut_${targetFont}${ext}`,
    outputMime: 'text/plain; charset=utf-8',
    outputBase64: outBuf.toString('base64'),
    fileType: 'text',
  };
}
