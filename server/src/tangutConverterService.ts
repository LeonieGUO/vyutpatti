import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { extractText } from 'unpdf';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type TangutFontScheme =
  | 'auto'
  | 'unicode'
  | 'jys'
  | 'tw_tangut'
  | 'tw_xmxh'
  | 'lid';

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
  pageCount?: number;
  previewTruncated?: boolean;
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
      { id: 'auto', label: '自動偵測 (Auto)', desc: 'Word 檔依字體名稱精準辨識不誤傷中文；純文字依編碼特徵自動判斷' },
      { id: 'unicode', label: 'Unicode 標準西夏文 (N4694 / 銀川體 / BabelStone)', desc: 'U+17000–U+18D7F 標準 Unicode 碼位' },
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
 * Identify font scheme from OOXML w:rFonts attribute values.
 */
function classifyDocxFontName(fontName: string): Exclude<TangutFontScheme, 'auto'> | null {
  const f = fontName.trim();
  if (!f) return null;
  const low = f.toLowerCase();
  // Unicode Tangut fonts
  if (
    low.includes('n4694') ||
    low.includes('babelstone') ||
    low.includes('yinchuan') ||
    low.includes('noto serif tangut') ||
    low.includes('noto sans tangut') ||
    low.includes('tangut unicode')
  ) {
    return 'unicode';
  }
  // JYS fonts
  if (
    f.includes('西夏字体') ||
    f.includes('西夏字體') ||
    f.includes('西夏古籍') ||
    low.includes('jys') ||
    low.includes('jingyongshi') ||
    low === 'xixia' ||
    low.includes('ningxia')
  ) {
    return 'jys';
  }
  // Taiwan XMXH
  if (f.includes('新明細黑') || f.includes('新明细黑') || low.includes('xmxh')) {
    return 'tw_xmxh';
  }
  // Taiwan tangut font (exact or legacy tangut without unicode qualifiers)
  if (low === 'tangut' || low === 'tangut font' || low.startsWith('tangut ')) {
    return 'tw_tangut';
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
    .replace(/&amp;/g, '&');
}

function encodeXmlEntities(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function targetFontWordName(targetFont: Exclude<TangutFontScheme, 'auto'>): string {
  switch (targetFont) {
    case 'unicode':
      return 'Tangut Yinchuan';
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

function extractRunFonts(runXml: string): string[] {
  const m = runXml.match(/<w:rFonts\b[^>]*>/);
  if (!m) return [];
  const tag = m[0];
  const names: string[] = [];
  const attrRe = /w:(?:ascii|hAnsi|eastAsia|cs)="([^"]+)"/g;
  let am: RegExpExecArray | null;
  while ((am = attrRe.exec(tag)) !== null) {
    if (am[1] && !names.includes(am[1])) {
      names.push(am[1]);
    }
  }
  return names;
}

function replaceRunFont(runXml: string, newFontName: string): string {
  const safeFont = newFontName.replace(/"/g, '');
  if (/<w:rFonts\b[^>]*\/>/.test(runXml)) {
    return runXml.replace(
      /<w:rFonts\b[^>]*\/>/,
      `<w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}"/>`
    );
  }
  if (/<w:rFonts\b[^>]*>/.test(runXml)) {
    return runXml.replace(
      /<w:rFonts\b[^>]*>/,
      `<w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}">`
    );
  }
  if (/<w:rPr>/.test(runXml)) {
    return runXml.replace(
      /<w:rPr>/,
      `<w:rPr><w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}"/>`
    );
  }
  return runXml.replace(
    /(<w:r\b[^>]*>)/,
    `$1<w:rPr><w:rFonts w:ascii="${safeFont}" w:hAnsi="${safeFont}" w:eastAsia="${safeFont}" w:cs="${safeFont}"/></w:rPr>`
  );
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

async function convertDocxBuffer(
  buffer: Buffer,
  filename: string,
  sourceFont: TangutFontScheme,
  targetFont: Exclude<TangutFontScheme, 'auto'>
): Promise<FileConvertResult> {
  const zip = await JSZip.loadAsync(buffer);
  const xmlPaths = Object.keys(zip.files).filter(
    (name) =>
      name === 'word/document.xml' ||
      name === 'word/footnotes.xml' ||
      name === 'word/endnotes.xml' ||
      /^word\/(?:header|footer)\d+\.xml$/.test(name)
  );

  let totalConverted = 0;
  let totalUnchanged = 0;
  const unmappedSet = new Set<string>();
  const detectedFontsInDoc: Record<string, number> = {};
  const schemeHits: Record<string, number> = {};
  const newFontName = targetFontWordName(targetFont);

  // First pass: see if document explicitly uses recognizable legacy Tangut font names
  let hasExplicitLegacyFont = false;
  for (const xmlPath of xmlPaths) {
    const file = zip.file(xmlPath);
    if (!file) continue;
    const xml = await file.async('string');
    const rRe = /<w:r\b[^>]*>[\s\S]*?<\/w:r>/g;
    let rm: RegExpExecArray | null;
    while ((rm = rRe.exec(xml)) !== null) {
      const fonts = extractRunFonts(rm[0]);
      for (const fn of fonts) {
        const cls = classifyDocxFontName(fn);
        if (cls && cls !== 'unicode') {
          hasExplicitLegacyFont = true;
          detectedFontsInDoc[fn] = (detectedFontsInDoc[fn] || 0) + 1;
        }
      }
    }
  }

  let docPlainPreview = '';
  let footnotesPlainPreview = '';

  // Second pass: convert XML runs accurately
  for (const xmlPath of xmlPaths) {
    const file = zip.file(xmlPath);
    if (!file) continue;
    const xml = await file.async('string');

    const convertedXml = xml.replace(/<w:r\b[^>]*>[\s\S]*?<\/w:r>/g, (runXml) => {
      const fonts = extractRunFonts(runXml);
      let runScheme: Exclude<TangutFontScheme, 'auto'> | null = null;
      for (const fn of fonts) {
        const cls = classifyDocxFontName(fn);
        if (cls) {
          runScheme = cls;
          break;
        }
      }

      // Decide which scheme to apply to this run
      let effectiveSource: Exclude<TangutFontScheme, 'auto'> | null = null;
      if (sourceFont === 'auto') {
        if (runScheme) {
          effectiveSource = runScheme;
        } else {
          // Check if run contains Unicode Tangut or L08-xxxx
          const rawText = Array.from(runXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g))
            .map((m) => decodeXmlEntities(m[1]))
            .join('');
          if (Array.from(rawText).some((c) => isUnicodeTangutChar(c.codePointAt(0) || 0))) {
            effectiveSource = 'unicode';
          } else if (targetFont !== 'lid' && /L08-\d{1,4}/i.test(rawText)) {
            effectiveSource = 'lid';
          }
        }
      } else if (sourceFont === 'unicode' || sourceFont === 'lid') {
        effectiveSource = sourceFont;
      } else {
        // User explicitly picked jys / tw_tangut / tw_xmxh:
        // If doc has explicit legacy font tags, only touch matching legacy runs so normal Chinese text stays intact!
        if (hasExplicitLegacyFont) {
          if (runScheme === sourceFont) {
            effectiveSource = sourceFont;
          }
        } else {
          effectiveSource = sourceFont;
        }
      }

      if (!effectiveSource || effectiveSource === targetFont) {
        return runXml;
      }

      let runChanged = false;
      const updatedRun = runXml.replace(/(<w:t\b[^>]*>)([\s\S]*?)(<\/w:t>)/g, (_full, openTag, body, closeTag) => {
        const plain = decodeXmlEntities(body);
        if (!plain) return _full;
        const res = convertTangutText(plain, effectiveSource!, targetFont);
        if (res.convertedCount > 0) {
          runChanged = true;
          totalConverted += res.convertedCount;
          totalUnchanged += res.unchangedCount;
          schemeHits[effectiveSource!] = (schemeHits[effectiveSource!] || 0) + res.convertedCount;
          for (const u of res.unmappedChars) unmappedSet.add(u);
          return `${openTag}${encodeXmlEntities(res.output)}${closeTag}`;
        }
        totalUnchanged += res.unchangedCount;
        return _full;
      });

      if (runChanged) {
        return replaceRunFont(updatedRun, newFontName);
      }
      return updatedRun;
    });

    zip.file(xmlPath, convertedXml);

    if (xmlPath === 'word/document.xml') {
      docPlainPreview = extractPlainTextFromWordXml(convertedXml);
    } else if (xmlPath === 'word/footnotes.xml') {
      footnotesPlainPreview = extractPlainTextFromWordXml(convertedXml);
    }
  }

  const outBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const baseName = filename.replace(/\.docx$/i, '');
  const outputFilename = `${baseName}_tangut_${targetFont}.docx`;

  const combinedPreview = footnotesPlainPreview
    ? `${docPlainPreview}\n\n——— 腳註 (Footnotes) ———\n${footnotesPlainPreview}`
    : docPlainPreview;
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
    previewTruncated,
  };
}

export async function convertTangutFile(
  buffer: Buffer,
  filename: string,
  sourceFont: TangutFontScheme = 'auto',
  targetFont: Exclude<TangutFontScheme, 'auto'> = 'unicode'
): Promise<FileConvertResult> {
  const lower = filename.toLowerCase();

  if (lower.endsWith('.docx')) {
    return convertDocxBuffer(buffer, filename, sourceFont, targetFont);
  }

  if (lower.endsWith('.pdf')) {
    const extracted = await extractText(new Uint8Array(buffer), { mergePages: false });
    const pages = Array.isArray(extracted.text) ? extracted.text : [String(extracted.text || '')];
    const joined = pages
      .map((p, idx) => `=== 第 ${idx + 1} 頁 ===\n${p}`)
      .join('\n\n');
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
      pageCount: pages.length,
    };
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
