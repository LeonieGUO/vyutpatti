import type { AncientBookEdition } from './ancientBookService.js';
import { parseGlossFenceBlocks, type ParsedGlossFenceBlock } from './manuscriptGlossParser.js';

export { parseGlossFenceBlocks, type ParsedGlossFenceBlock };

export type ManuscriptTexLayoutStyle = 'woodblock' | 'table' | 'horizontal' | 'leipzig';
export type ManuscriptTexBorderTheme = 'black' | 'red' | 'bamboo';
export type ManuscriptTexFontPreset = 'auto' | 'macos' | 'overleaf' | 'babelstone';

export interface ManuscriptTexExportOptions {
  book: AncientBookEdition;
  scope: 'folio' | 'book';
  folioNumber?: number;
  halfFilter?: 'both' | 'right' | 'left';
  includeGlosses?: boolean;
  includeSubText?: boolean;
  showExampleHeader?: boolean;
  pageBreakPerFolio?: boolean;
  standalone?: boolean;
  layoutStyle?: ManuscriptTexLayoutStyle;
  borderTheme?: ManuscriptTexBorderTheme;
  fontPreset?: ManuscriptTexFontPreset;
  glossEntries?: Array<{ key: string; glossMarkdown: string; location?: string }>;
  glossPkg?: 'expex' | 'gb4e';
  tangutFont?: string;
  cjkFont?: string;
  mainFont?: string;
}

export interface ManuscriptTexExportStats {
  folioCount: number;
  columnCount: number;
  tangutChars: number;
  glossCount: number;
  lineCount: number;
  byteLength: number;
}

const TEX_SPECIALS: Record<string, string> = {
  '\\': '\\textbackslash{}',
  '&': '\\&',
  '%': '\\%',
  $: '\\$',
  '#': '\\#',
  _: '\\_',
  '{': '\\{',
  '}': '\\}',
  '~': '\\textasciitilde{}',
  '^': '\\textasciicircum{}',
};

export function isTangutCp(cp: number): boolean {
  return (
    cp === 0x16fe0 ||
    (cp >= 0x17000 && cp <= 0x187ff) ||
    (cp >= 0x18800 && cp <= 0x18aff) ||
    (cp >= 0x18d00 && cp <= 0x18dff)
  );
}

export function isTibetanCp(cp: number): boolean {
  return cp >= 0x0f00 && cp <= 0x0fff;
}

export function escapeTexPlain(text: string): string {
  let out = '';
  for (const ch of text) {
    out += TEX_SPECIALS[ch] ?? ch;
  }
  return out;
}

function escapePlainWithLeipzigSmallCaps(text: string): string {
  let out = '';
  let i = 0;
  let parenDepth = 0;
  const tagRe = /^([123])(SG|PL|DU)(?=$|[-=.:;/])|^([A-Z]{2,6})(?=$|[-=.:;/])/;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '(' || ch === '（') {
      parenDepth += 1;
      out += TEX_SPECIALS[ch] ?? ch;
      i += 1;
      continue;
    }
    if (ch === ')' || ch === '）') {
      parenDepth = Math.max(0, parenDepth - 1);
      out += TEX_SPECIALS[ch] ?? ch;
      i += 1;
      continue;
    }
    const prev = i > 0 ? text[i - 1] : '';
    const atBoundary = i === 0 || /[-=.:;/\s]/.test(prev);
    if (parenDepth === 0 && atBoundary) {
      const m = text.slice(i).match(tagRe);
      if (m) {
        if (m[1] && m[2]) {
          out += `${m[1]}\\textsc{${m[2].toLowerCase()}}`;
          i += m[0].length;
          continue;
        }
        if (m[3]) {
          out += `\\textsc{${m[3].toLowerCase()}}`;
          i += m[0].length;
          continue;
        }
      }
    }
    out += TEX_SPECIALS[ch] ?? ch;
    i += 1;
  }
  return out;
}

function formatMultiscriptTexInternal(text: string, plainFormatter: (s: string) => string): string {
  if (!text) return '';
  type ScriptMode = 'plain' | 'tangut' | 'tibetan';
  let out = '';
  let buf = '';
  let mode: ScriptMode = 'plain';
  const flush = () => {
    if (!buf) return;
    if (mode === 'tangut') out += `{\\tangutfont ${buf}}`;
    else if (mode === 'tibetan') out += `{\\tibetanfont ${buf}}`;
    else out += plainFormatter(buf);
    buf = '';
  };
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    const nextMode: ScriptMode = isTangutCp(cp) ? 'tangut' : isTibetanCp(cp) ? 'tibetan' : 'plain';
    if (buf && nextMode !== mode) flush();
    mode = nextMode;
    buf += ch;
  }
  flush();
  return out;
}

export function formatMultiscriptTex(text: string): string {
  return formatMultiscriptTexInternal(text, escapeTexPlain);
}

export function buildFontFallbackChain(
  primary: string,
  defaults: string[],
  setter: (font: string) => string,
  emptyFallback = '',
): string {
  const ordered: string[] = [];
  for (const name of [primary, ...defaults]) {
    const clean = (name || '').trim();
    if (clean && !ordered.includes(clean)) ordered.push(clean);
  }
  const build = (idx: number): string => {
    if (idx >= ordered.length) return emptyFallback;
    const f = ordered[idx];
    const nxt = build(idx + 1);
    if (nxt) return `\\IfFontExistsTF{${f}}{${setter(f)}}{%\n  ${nxt}\n}`;
    return `\\IfFontExistsTF{${f}}{${setter(f)}}{}`;
  };
  return build(0);
}

export interface FontPresetConfig {
  mainPrimary: string;
  mainFallbacks: string[];
  cjkPrimary: string;
  cjkFallbacks: string[];
  tangutPrimary: string;
  tangutFallbacks: string[];
}

export function resolveFontPreset(
  preset: ManuscriptTexFontPreset = 'auto',
  overrides?: { mainFont?: string; cjkFont?: string; tangutFont?: string },
): FontPresetConfig {
  const presets: Record<ManuscriptTexFontPreset, FontPresetConfig> = {
    auto: {
      mainPrimary: 'Charis SIL',
      mainFallbacks: ['Gentium Plus', 'Doulos SIL', 'Libertinus Serif', 'Linux Libertine O', 'Times New Roman', 'Georgia', 'DejaVu Serif'],
      cjkPrimary: 'Noto Serif CJK SC',
      cjkFallbacks: ['Songti SC', 'Songti TC', 'Source Han Serif SC', 'STSong', 'FandolSong', 'PingFang SC', 'PingFang TC', 'Hiragino Mincho ProN'],
      tangutPrimary: 'BabelStone Tangut Wenhai',
      tangutFallbacks: ['Noto Serif Tangut', 'Tangut N4694', 'Tangut Yinchuan'],
    },
    macos: {
      mainPrimary: 'Times New Roman',
      mainFallbacks: ['Charis SIL', 'Georgia', 'Palatino', 'DejaVu Serif'],
      cjkPrimary: 'Songti TC',
      cjkFallbacks: ['Songti SC', 'STSong', 'PingFang TC', 'Noto Serif CJK SC'],
      tangutPrimary: 'Noto Serif Tangut',
      tangutFallbacks: ['Tangut N4694', 'BabelStone Tangut Wenhai', 'Tangut Yinchuan'],
    },
    overleaf: {
      mainPrimary: 'Charis SIL',
      mainFallbacks: ['Libertinus Serif', 'DejaVu Serif', 'TeX Gyre Termes'],
      cjkPrimary: 'Noto Serif CJK SC',
      cjkFallbacks: ['FandolSong', 'Noto Sans CJK SC'],
      tangutPrimary: 'Noto Serif Tangut',
      tangutFallbacks: ['BabelStone Tangut Wenhai', 'Tangut N4694', 'Tangut Yinchuan'],
    },
    babelstone: {
      mainPrimary: 'Charis SIL',
      mainFallbacks: ['Gentium Plus', 'Doulos SIL', 'Times New Roman', 'DejaVu Serif'],
      cjkPrimary: 'Source Han Serif TC',
      cjkFallbacks: ['Noto Serif CJK TC', 'Noto Serif CJK SC', 'Songti TC', 'Songti SC', 'FandolSong'],
      tangutPrimary: 'BabelStone Tangut Wenhai',
      tangutFallbacks: ['Tangut Yinchuan', 'Tangut N4694', 'Noto Serif Tangut'],
    },
  };
  const base = presets[preset] || presets.auto;
  return {
    mainPrimary: overrides?.mainFont?.trim() || base.mainPrimary,
    mainFallbacks: base.mainFallbacks,
    cjkPrimary: overrides?.cjkFont?.trim() || base.cjkPrimary,
    cjkFallbacks: base.cjkFallbacks,
    tangutPrimary: overrides?.tangutFont?.trim() || base.tangutPrimary,
    tangutFallbacks: base.tangutFallbacks,
  };
}

function formatGlossTokenTex(tok: string, isLeipzigGlossTier = false, isFirstToken = false): string {
  const trimmed = tok.trim();
  const isBraceGrouped = trimmed.startsWith('{') && trimmed.endsWith('}') && trimmed.length >= 2;
  const isBracketGrouped =
    !isBraceGrouped && trimmed.startsWith('[') && trimmed.endsWith(']') && trimmed.length >= 2;
  const inner = isBraceGrouped || isBracketGrouped ? trimmed.slice(1, -1) : trimmed;
  const formatted = isLeipzigGlossTier
    ? formatMultiscriptTexInternal(inner, escapePlainWithLeipzigSmallCaps)
    : formatMultiscriptTex(inner);
  const needsBraces =
    isBraceGrouped ||
    isBracketGrouped ||
    /\s/.test(inner) ||
    (isFirstToken && formatted.startsWith('['));
  return needsBraces ? `{${formatted}}` : formatted;
}

export function convertGlossMarkdownToLatex(
  glossMarkdown: string,
  glossPkg: 'expex' | 'gb4e',
  opts?: { showExampleHeader?: boolean; fallbackLabel?: string },
): { tex: string; count: number } {
  const showHeader = opts?.showExampleHeader !== false;
  const blocks: string[] = [];
  for (const { numLabel, exText, ft, tiers } of parseGlossFenceBlocks(glossMarkdown, false)) {
    if (tiers.length === 0) continue;
    const fmtTiers = tiers.map((tier, idx) => {
      const isGlossTier = tier.tag === 'glc' || (tiers.length >= 3 && idx === tiers.length - 1);
      return tier.tokens.map((tok, tokIdx) => formatGlossTokenTex(tok, isGlossTier, tokIdx === 0));
    });
    const effectiveNum = numLabel || opts?.fallbackLabel || '';
    const headerParts: string[] = [];
    if (effectiveNum) {
      headerParts.push(`{\\small\\ttfamily\\color{vyutpattiMuted} ${formatMultiscriptTex(effectiveNum)}}`);
    }
    if (exText) headerParts.push(formatMultiscriptTex(exText));
    const headerTex = showHeader && headerParts.length > 0 ? headerParts.join('\\quad ') : '';
    const safeFtTex = ft ? formatMultiscriptTex(ft).replace(/^\[/, '{[}') : '';

    if (glossPkg === 'gb4e') {
      const lines = ['\\begin{exe}'];
      if (effectiveNum && !showHeader) lines.push(`% ${effectiveNum}`);
      if (fmtTiers.length === 1) {
        lines.push(`\\ex ${headerTex ? `${headerTex}\\\\` : ''}${fmtTiers[0].join(' ')}`);
      } else if (fmtTiers.length === 2) {
        lines.push(headerTex ? `\\ex ${headerTex}` : '\\ex');
        lines.push(`\\gll ${fmtTiers[0].join(' ')} \\\\`);
        lines.push(`     ${fmtTiers[1].join(' ')} \\\\`);
      } else {
        const tier3 = fmtTiers[fmtTiers.length - 1];
        lines.push(headerTex ? `\\ex ${headerTex}` : '\\ex');
        lines.push(`\\glll ${fmtTiers[0].join(' ')} \\\\`);
        lines.push(`      ${fmtTiers[1].join(' ')} \\\\`);
        lines.push(`      ${tier3.join(' ')} \\\\`);
      }
      if (safeFtTex) lines.push(`\\glt \`${safeFtTex}'`);
      lines.push('\\end{exe}');
      blocks.push(lines.join('\n'));
    } else {
      const lines = ['\\ex'];
      if (effectiveNum && !showHeader) lines.push(`% ${effectiveNum}`);
      lines.push('\\begingl');
      if (headerTex) lines.push(`\\glpreamble ${headerTex.replace(/^\[/, '{[}')} //`);
      fmtTiers.forEach((row, idx) => {
        const cmd = idx === 0 ? '\\gla' : idx === 1 ? '\\glb' : '\\glc';
        lines.push(`${cmd} ${row.join(' ')} //`);
      });
      if (safeFtTex) lines.push(`\\glft ${safeFtTex} //`);
      lines.push('\\endgl', '\\xe');
      blocks.push(lines.join('\n'));
    }
  }
  return { tex: blocks.join('\n\n'), count: blocks.length };
}

export function computeTexStats(
  tex: string,
  folioCount: number,
  columnCount: number,
  glossCount: number,
): ManuscriptTexExportStats {
  let tangutChars = 0;
  for (const ch of tex) {
    const cp = ch.codePointAt(0) || 0;
    if (isTangutCp(cp)) tangutChars += 1;
  }
  return {
    folioCount,
    columnCount,
    tangutChars,
    glossCount,
    lineCount: tex ? tex.split('\n').length : 0,
    byteLength: Buffer.byteLength(tex, 'utf-8'),
  };
}
