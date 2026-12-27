import { useState, type ReactNode } from 'react';
import { Check, Code2, Copy, FileCode, FileText, Languages } from 'lucide-react';

interface ParsedGloss {
  num: string;
  ex: string;
  glaTokens: string[];
  glbTokens: string[];
  glcTokens: string[];
  ft: string;
  aligned: boolean;
}

const LEIPZIG_TAGS =
  '1SG|2SG|3SG|1PL|2PL|3PL|1DU|2DU|3DU|DIR1|DIR2|DIR|NOM|ACC|GEN|DAT|LOC|ABL|ALL|ERG|ABS|OBL|OBJ|INSTR|INST|INS|INE|SUPE|SUBE|VOC|TERM|TOP|FOC|CAUS|APPL|APPR|IMP|IND|INDF|OPT|SUBJ|POT|PRS|PST|FUT|PFV|IPFV|IMPF|AOR|PRF|PROG|DUR|ACT|MID|PASS|PPP|PTCP|CVB|CONV|INF|AUX|COP|EXV|EX|SFP|FNL|COORD|CONJ|COND|CONC|DISJ|CMPR|COMP|NegP|NEG|PROH|NP|DEM|PROX|DIST|POSS|HON|ADV|ADJ|PART|CLF|PL|SG|DU|M|F|N|Q|AntiERG|QUOT|NMLZ|COM|ORD|NVOL|VOL|INTR|TR|RECP|RCP|REFL|AGR|NEC|MOD|LV|PN|TMP|REL|REDUP|RED|ITR|DISTR|INT';

const LEIPZIG_ABBR_RE = new RegExp(
  `(^|[\\s(\\[（,;；/·])([-=.~]?(?:${LEIPZIG_TAGS})(?:[-.:=~](?:${LEIPZIG_TAGS}))*[-=~]?)(?=$|[\\s)\\]）,:;；/·（(])` +
    `|(^|[\\s(\\[（,;；/·])((?:${LEIPZIG_TAGS})(?:[-.:=~](?:${LEIPZIG_TAGS}))*[-=~])(?=[^\\s\\-=~])` +
    `|([-=.~](?:${LEIPZIG_TAGS})(?:[-.:=~](?:${LEIPZIG_TAGS}))*)(?=$|[\\s)\\]）,:;；/·（(\\-=.~])`,
  'g',
);

function renderLeipzigGlossText(raw: string): ReactNode {
  if (!raw) return '—';
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  LEIPZIG_ABBR_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = LEIPZIG_ABBR_RE.exec(raw)) !== null) {
    const prefix = match[1] || match[3] || '';
    const abbr = match[2] || match[4] || match[5] || '';
    if (!abbr) continue;
    const abbrStart = match.index + prefix.length;
    if (abbrStart > lastIndex) {
      parts.push(raw.slice(lastIndex, abbrStart));
    }
    parts.push(
      <span key={key++} className="leipzig-tag">
        {abbr}
      </span>,
    );
    lastIndex = abbrStart + abbr.length;
  }

  if (lastIndex < raw.length) {
    parts.push(raw.slice(lastIndex));
  }
  return parts.length > 0 ? parts : raw;
}

/**
 * Parses a \glc line supporting BOTH bare tokens AND bracketed multi-word tokens `[...]`,
 * e.g. `出家(pra-vraj)-GEN Dharma -TOP [to be a deputy-NP-補語標記] -AUX SFP`.
 * Handles non-breaking spaces (\u00A0) and nested brackets cleanly.
 */
export function parseGlcTokens(raw: string): string[] {
  const cleaned = raw.replace(/\u00a0/g, ' ').trim();
  if (!cleaned) return [];

  const items: string[] = [];
  let i = 0;
  const n = cleaned.length;

  while (i < n) {
    while (i < n && /\s/.test(cleaned[i])) i += 1;
    if (i >= n) break;

    if (cleaned[i] === '[') {
      let depth = 1;
      const start = i + 1;
      i += 1;
      while (i < n && depth > 0) {
        if (cleaned[i] === '[') depth += 1;
        else if (cleaned[i] === ']') depth -= 1;
        i += 1;
      }
      const inside = depth === 0 ? cleaned.slice(start, i - 1).trim() : cleaned.slice(start).trim();
      if (inside) items.push(inside);
    } else {
      const start = i;
      while (i < n && !/\s/.test(cleaned[i])) i += 1;
      const tok = cleaned.slice(start, i).trim();
      if (tok) items.push(tok);
    }
  }

  return items;
}

function formatExampleNum(rawNum: string): string {
  const t = rawNum.trim();
  if (!t) return '';
  // Preserve human-readable clause headings like "第 1 句" / "Clause 1" as-is!
  if (/^第\s*\d+\s*句|^Clause\s+\d+|^\(.*\)$/i.test(t)) return t;
  if (/^\d+[a-z]?$/i.test(t)) return `(${t})`;
  return t;
}

function isHeadingStyleNum(num: string): boolean {
  return /^第\s*\d+\s*句|^Clause\s+\d+/i.test(num.trim());
}

export function toLatexExpex(parsed: ParsedGloss): string {
  const lines = ['\\ex'];
  if (parsed.ex) lines.push(`% ${parsed.ex}`);
  lines.push('\\begingl');
  if (parsed.glaTokens.length) lines.push(`\\gla ${parsed.glaTokens.join(' ')} //`);
  if (parsed.glbTokens.length) lines.push(`\\glb ${parsed.glbTokens.join(' ')} //`);
  if (parsed.glcTokens.length) {
    const glcTex = parsed.glcTokens
      .map((t) => (/\s/.test(t) ? `{${t}}` : t))
      .join(' ');
    lines.push(`\\glc ${glcTex} //`);
  }
  if (parsed.ft) lines.push(`\\glft 「${parsed.ft.replace(/^[“「]|[”」]$/g, '')}」 //`);
  lines.push('\\endgl');
  lines.push('\\xe');
  return lines.join('\n');
}

function escapeTypstContent(text: string): string {
  return text.replace(/([\\#$*_<>@\[\]`])/g, '\\$1');
}

function formatTypstGlcToken(raw: string): string {
  const parts: string[] = [];
  let lastIndex = 0;
  LEIPZIG_ABBR_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = LEIPZIG_ABBR_RE.exec(raw)) !== null) {
    const prefix = match[1] || match[3] || '';
    const abbr = match[2] || match[4] || match[5] || '';
    if (!abbr) continue;
    const abbrStart = match.index + prefix.length;
    if (abbrStart > lastIndex) {
      parts.push(escapeTypstContent(raw.slice(lastIndex, abbrStart)));
    }
    parts.push(`#smallcaps[${escapeTypstContent(abbr.toLowerCase())}]`);
    lastIndex = abbrStart + abbr.length;
  }
  if (lastIndex < raw.length) {
    parts.push(escapeTypstContent(raw.slice(lastIndex)));
  }
  return parts.join('') || escapeTypstContent(raw);
}

/**
 * Generates publication-ready Typst code compatible with `@preview/leipzig-glossing:0.5.0`
 * (ready to paste directly into typst.app or local Typst manuscripts).
 */
export function toTypstLeipzig(parsed: ParsedGloss, includeImport = true): string {
  const lines: string[] = [];
  if (includeImport) {
    lines.push('#import "@preview/leipzig-glossing:0.5.0": example', '');
  }
  lines.push('#example((');
  if (parsed.ex) {
    const headerPrefix = parsed.num ? `${parsed.num}: ` : '';
    lines.push(`  header: [${escapeTypstContent(headerPrefix + parsed.ex)}],`);
  }
  if (parsed.glaTokens.length) {
    lines.push(
      `  source: (${parsed.glaTokens.map((t) => `[${escapeTypstContent(t)}]`).join(', ')}),`,
    );
  }
  if (parsed.glbTokens.length) {
    lines.push(
      `  transliteration: (${parsed.glbTokens.map((t) => `[${escapeTypstContent(t)}]`).join(', ')}),`,
    );
  }
  if (parsed.glcTokens.length) {
    lines.push(
      `  morphemes: (${parsed.glcTokens.map((t) => `[${formatTypstGlcToken(t)}]`).join(', ')}),`,
    );
  }
  if (parsed.ft) {
    const cleanFt = parsed.ft.replace(/^[“「]|[”」]$/g, '');
    lines.push(`  translation: [“${escapeTypstContent(cleanFt)}”],`);
  }
  lines.push('))');
  return lines.join('\n');
}

const ZERO_WIDTH_CHAR_RE = /^[\p{Mn}\p{Me}\p{Cf}]$/u;

function isEastAsianWideCp(cp: number): boolean {
  return (
    (cp >= 0x17000 && cp <= 0x18aff) ||
    (cp >= 0x18d00 && cp <= 0x18d7f) ||
    cp === 0x16fe0 ||
    (cp >= 0x1100 && cp <= 0x115f) ||
    cp === 0x2329 ||
    cp === 0x232a ||
    (cp >= 0x2e80 && cp <= 0x303e) ||
    (cp >= 0x3040 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe19) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff01 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

export function visualDisplayWidth(text: string): number {
  let width = 0;
  for (const ch of text || '') {
    if (ZERO_WIDTH_CHAR_RE.test(ch)) continue;
    const cp = ch.codePointAt(0) || 0;
    if (
      cp === 0x0f71 ||
      (cp >= 0x0f72 && cp <= 0x0f84) ||
      cp === 0x0f86 ||
      cp === 0x0f87 ||
      (cp >= 0x0f90 && cp <= 0x0fbc)
    ) {
      continue;
    }
    width += isEastAsianWideCp(cp) ? 2 : 1;
  }
  return width;
}

function padVisualRight(text: string, targetWidth: number): string {
  const w = visualDisplayWidth(text);
  return w >= targetWidth ? text : text + ' '.repeat(targetWidth - w);
}

/**
 * Generates space-aligned monospace plain text (.txt):
 * Line 1: original text (\ex)
 * Line 2: segmented tokens (\gla)
 * Line 3: IPA / transliteration (\glb)
 * Line 4: morpheme gloss (\glc)
 * (Optional header [num] and free translation \ft)
 */
export function toAlignedPlainText(
  parsed: ParsedGloss,
  opts?: { showHeader?: boolean; includeTranslation?: boolean; columnGap?: number },
): string {
  const showHeader = opts?.showHeader !== false;
  const includeTranslation = opts?.includeTranslation !== false;
  const gapSpaces = ' '.repeat(Math.max(1, Math.min(8, Math.round(opts?.columnGap ?? 2))));

  const tiers: string[][] = [];
  if (parsed.glaTokens.length) tiers.push(parsed.glaTokens);
  if (parsed.glbTokens.length) tiers.push(parsed.glbTokens);
  if (parsed.glcTokens.length) tiers.push(parsed.glcTokens);

  const colCount = tiers.reduce((acc, row) => Math.max(acc, row.length), 0);
  const colWidths = Array.from({ length: colCount }, (_, idx) => {
    let maxW = 0;
    for (const row of tiers) {
      const w = visualDisplayWidth(row[idx] ?? '');
      if (w > maxW) maxW = w;
    }
    return maxW;
  });

  const out: string[] = [];
  if (showHeader && parsed.num) {
    out.push(`[${parsed.num}]`);
  }
  const orig = parsed.ex || (parsed.glaTokens.length ? parsed.glaTokens.join('') : '');
  if (orig) {
    out.push(orig);
  }
  for (const row of tiers) {
    out.push(
      colWidths
        .map((w, idx) => padVisualRight(row[idx] ?? '', w))
        .join(gapSpaces)
        .trimEnd(),
    );
  }
  if (includeTranslation && parsed.ft) {
    out.push(`譯文：${parsed.ft}`);
  }
  return out.join('\n');
}

export function parseGlossContentAll(raw: string): ParsedGloss[] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ParsedGloss[] = [];
  let num = '';
  let ex = '';
  let gla = '';
  let glb = '';
  let glc = '';
  let ft = '';

  const flush = () => {
    if (!num && !ex && !gla && !glb && !glc && !ft) return;
    let curNum = num;
    let curEx = ex;
    if (!curNum && curEx) {
      const numMatch = curEx.match(/^(\(\d+[a-z]?\))\s+([\s\S]+)$/);
      if (numMatch) {
        curNum = numMatch[1];
        curEx = numMatch[2];
      }
    }
    const glaTokens = gla ? gla.trim().split(/\s+/).filter(Boolean) : [];
    const glbTokens = glb ? glb.trim().split(/\s+/).filter(Boolean) : [];
    const glcTokens = glc ? parseGlcTokens(glc) : [];
    const aligned =
      glaTokens.length > 0 &&
      glaTokens.length === glbTokens.length &&
      glaTokens.length === glcTokens.length;
    items.push({
      num: formatExampleNum(curNum),
      ex: curEx,
      glaTokens,
      glbTokens,
      glcTokens,
      ft,
      aligned,
    });
    num = '';
    ex = '';
    gla = '';
    glb = '';
    glc = '';
    ft = '';
  };

  for (const line of lines) {
    if (/^\\num(?:\s|$)/.test(line)) {
      if (gla || glb || glc || ex || num) flush();
      num = line.replace(/^\\num\s*/, '');
    } else if (/^\\ex(?:\s|$)/.test(line)) {
      if (ex || gla || glb || glc) flush();
      ex = line.replace(/^\\ex\s*/, '');
    } else if (/^\\gla(?:\s|$)/.test(line)) {
      if (gla) flush();
      gla = line.replace(/^\\gla\s*/, '');
    } else if (/^\\glb(?:\s|$)/.test(line)) {
      glb = line.replace(/^\\glb\s*/, '');
    } else if (/^\\glc(?:\s|$)/.test(line)) {
      glc = line.replace(/^\\glc\s*/, '');
    } else if (/^\\ft(?:\s|$)/.test(line)) {
      ft = line.replace(/^\\ft\s*/, '');
    }
  }
  flush();

  if (items.length === 0) {
    items.push({
      num: '',
      ex: '',
      glaTokens: [],
      glbTokens: [],
      glcTokens: [],
      ft: '',
      aligned: false,
    });
  }
  return items;
}

export function parseGlossContent(raw: string): ParsedGloss {
  return parseGlossContentAll(raw)[0];
}

function serializeParsedGlossRaw(p: ParsedGloss): string {
  const out: string[] = [];
  if (p.num) out.push(`\\num ${p.num}`);
  if (p.ex) out.push(`\\ex ${p.ex}`);
  if (p.glaTokens.length) out.push(`\\gla ${p.glaTokens.join(' ')}`);
  if (p.glbTokens.length) out.push(`\\glb ${p.glbTokens.join(' ')}`);
  if (p.glcTokens.length) {
    out.push(`\\glc ${p.glcTokens.map((t) => (/\s/.test(t) ? `[${t}]` : t)).join(' ')}`);
  }
  if (p.ft) out.push(`\\ft ${p.ft}`);
  return out.join('\n');
}

export function GlossBlock({
  code,
  exampleNumber,
  compactHeader = false,
}: {
  code: string;
  exampleNumber?: string;
  compactHeader?: boolean;
}) {
  const allParsed = parseGlossContentAll(code);
  if (allParsed.length > 1) {
    return (
      <>
        {allParsed.map((item, idx) => (
          <SingleGlossBlock
            key={`${item.num || idx}-${item.ex.slice(0, 12)}`}
            code={serializeParsedGlossRaw(item)}
            parsed={item}
            exampleNumber={idx === 0 ? exampleNumber : undefined}
            compactHeader={compactHeader}
          />
        ))}
      </>
    );
  }
  return (
    <SingleGlossBlock
      code={code}
      parsed={allParsed[0]}
      exampleNumber={exampleNumber}
      compactHeader={compactHeader}
    />
  );
}

function SingleGlossBlock({
  code,
  parsed,
  exampleNumber,
  compactHeader = false,
}: {
  code: string;
  parsed: ParsedGloss;
  exampleNumber?: string;
  compactHeader?: boolean;
}) {
  const [showRaw, setShowRaw] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedTex, setCopiedTex] = useState(false);
  const [copiedTypst, setCopiedTypst] = useState(false);
  const [copiedTxt, setCopiedTxt] = useState(false);

  const displayNum = exampleNumber ? formatExampleNum(exampleNumber) : parsed.num;
  const maxCols = Math.max(
    parsed.glaTokens.length,
    parsed.glbTokens.length,
    parsed.glcTokens.length,
  );

  const handleCopy = async () => {
    const fenced = `\`\`\`gloss\n${code.trim()}\n\`\`\``;
    await navigator.clipboard.writeText(fenced);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyTex = async () => {
    await navigator.clipboard.writeText(toLatexExpex(parsed));
    setCopiedTex(true);
    setTimeout(() => setCopiedTex(false), 1800);
  };

  const handleCopyTypst = async () => {
    await navigator.clipboard.writeText(toTypstLeipzig(parsed, true));
    setCopiedTypst(true);
    setTimeout(() => setCopiedTypst(false), 1800);
  };

  const handleCopyTxt = async () => {
    await navigator.clipboard.writeText(toAlignedPlainText(parsed));
    setCopiedTxt(true);
    setTimeout(() => setCopiedTxt(false), 1800);
  };

  const headingStyleNum = Boolean(displayNum && isHeadingStyleNum(displayNum));

  return (
    <div
      className="group/gloss my-4 pb-5 border-b last:border-b-0"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      {/* Minimalist Heading & Hover-Reveal Utility Controls (LaTeX / Obsidian ling-gloss aesthetic) */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          {headingStyleNum ? (
            <h4
              className="text-[14.5px] font-semibold tracking-wide m-0"
              style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-zh-stack)' }}
            >
              {displayNum}
            </h4>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              <Languages className="w-3 h-3 opacity-70" style={{ color: 'var(--accent)' }} />
              <span>Leipzig Gloss</span>
            </span>
          )}
          {maxCols > 0 && (
            <span
              className="text-[10px] font-mono opacity-0 group-hover/gloss:opacity-75 transition-opacity whitespace-nowrap"
              style={{
                color: parsed.aligned ? 'var(--emerald)' : 'var(--accent)',
              }}
            >
              {parsed.aligned ? `✓ ${maxCols} 詞對齊` : `${maxCols} 詞`}
            </span>
          )}
        </div>

        <div
          className={`flex items-center gap-1 shrink-0 text-[11px] transition-opacity ${
            compactHeader ? 'opacity-70 group-hover/gloss:opacity-100' : 'opacity-45 group-hover/gloss:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer whitespace-nowrap"
            title="切換 Obsidian 相容 ```gloss 原始語法"
          >
            <Code2 className="w-3 h-3" />
            <span>{showRaw ? '排版' : '原始碼'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer whitespace-nowrap"
            title="複製 Obsidian 相容 ```gloss 程式碼塊"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? '已複製' : 'Obsidian'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyTex()}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer whitespace-nowrap"
            title="複製 LaTeX ExPex 行間注釋代碼"
          >
            {copiedTex ? <Check className="w-3 h-3 text-emerald-500" /> : <FileCode className="w-3 h-3" />}
            <span>{copiedTex ? '已複製' : 'LaTeX'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyTypst()}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer whitespace-nowrap"
            title="複製 Typst (@preview/leipzig-glossing) 代碼，可直接貼入 typst.app"
          >
            {copiedTypst ? <Check className="w-3 h-3 text-emerald-500" /> : <FileCode className="w-3 h-3" />}
            <span>{copiedTypst ? '已複製' : 'Typst'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyTxt()}
            className="ghost-btn inline-flex items-center gap-1 px-2 py-0.5 cursor-pointer whitespace-nowrap"
            title="複製空格排版對齊純文字（原文／分詞／IPA／字義）"
          >
            {copiedTxt ? <Check className="w-3 h-3 text-emerald-500" /> : <FileText className="w-3 h-3" />}
            <span>{copiedTxt ? '已複製' : 'TXT'}</span>
          </button>
        </div>
      </div>

      {showRaw ? (
        <pre
          className="p-3.5 rounded-xl text-xs overflow-x-auto m-0 leading-relaxed"
          style={{
            fontFamily: 'var(--font-mono)',
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          {`\`\`\`gloss\n${code.trim()}\n\`\`\``}
        </pre>
      ) : (
        <div className={`${headingStyleNum ? 'pl-3 sm:pl-5' : ''} space-y-3.5`}>
          {/* Full Proofread Original Line (\ex) */}
          {parsed.ex && (
            <div className="flex items-baseline gap-3">
              {displayNum && !headingStyleNum && (
                <span
                  className="text-sm font-serif shrink-0 select-none"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {displayNum}
                </span>
              )}
              <div
                className="leipzig-gloss-ex text-[1.16rem] sm:text-[1.22rem] min-w-0 flex-1"
                style={{ color: 'var(--text-primary)' }}
              >
                {parsed.ex}
              </div>
            </div>
          )}

          {/* Borderless Wrapping Leipzig Interlinear Columns (\gla / \glb / \glc) */}
          {maxCols > 0 && (
            <div className={`leipzig-gloss-grid ${displayNum && !headingStyleNum ? 'pl-7 sm:pl-8' : ''}`}>
              {Array.from({ length: maxCols }).map((_, idx) => (
                <div key={idx} className="leipzig-gloss-col">
                  <span className="leipzig-gla">{parsed.glaTokens[idx] || '—'}</span>
                  <span className="leipzig-glb">{parsed.glbTokens[idx] || '—'}</span>
                  <span className="leipzig-glc">
                    {renderLeipzigGlossText(parsed.glcTokens[idx] || '—')}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Free Translation (\ft) in refined scholarly italics */}
          {parsed.ft && (
            <div className={`leipzig-ft ${displayNum && !headingStyleNum ? 'pl-7 sm:pl-8' : ''}`}>
              {parsed.ft}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
