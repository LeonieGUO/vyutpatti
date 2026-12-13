import { useState, type ReactNode } from 'react';
import { Check, Code2, Copy, Languages } from 'lucide-react';

interface ParsedGloss {
  num: string;
  ex: string;
  glaTokens: string[];
  glbTokens: string[];
  glcTokens: string[];
  ft: string;
  aligned: boolean;
}

const LEIPZIG_ABBR_RE =
  /(^|[-.:=\s(])(1SG|2SG|3SG|1PL|2PL|3PL|1DU|2DU|3DU|NOM|ACC|GEN|DAT|LOC|ABL|ALL|ERG|ABS|INST|INS|VOC|TERM|TOP|FOC|CAUS|IMP|IND|OPT|SUBJ|POT|PRS|PST|FUT|PFV|IPFV|AOR|PRF|ACT|MID|PASS|PPP|PTCP|CVB|CONV|INF|AUX|COP|SFP|COORD|CONJ|NegP|NEG|NP|DEM|HON|ADV|ADJ|PART|CLF|DIR|PL|SG|DU|M|F|N|Q)(?=$|[-.:=\s),/;])/g;

function renderLeipzigGlossText(raw: string): ReactNode {
  if (!raw) return '—';
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;
  LEIPZIG_ABBR_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = LEIPZIG_ABBR_RE.exec(raw)) !== null) {
    const prefix = match[1];
    const abbr = match[2];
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

function parseGlcTokens(raw: string): string[] {
  const items: string[] = [];
  let i = 0;
  const n = raw.length;
  let foundBracket = false;

  while (i < n) {
    if (raw[i] === '[') {
      foundBracket = true;
      let depth = 1;
      const start = i + 1;
      i += 1;
      while (i < n && depth > 0) {
        if (raw[i] === '[') depth += 1;
        else if (raw[i] === ']') depth -= 1;
        i += 1;
      }
      if (depth === 0) {
        items.push(raw.slice(start, i - 1).trim());
      } else {
        items.push(raw.slice(start).trim());
      }
    } else {
      i += 1;
    }
  }

  if (foundBracket && items.length > 0) {
    return items;
  }
  return raw.trim() ? raw.trim().split(/\s+/) : [];
}

function parseGlossContent(raw: string): ParsedGloss {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let num = '';
  let ex = '';
  let gla = '';
  let glb = '';
  let glc = '';
  let ft = '';

  for (const line of lines) {
    if (line.startsWith('\\num')) num = line.replace(/^\\num\s*/, '');
    else if (line.startsWith('\\ex')) ex = line.replace(/^\\ex\s*/, '');
    else if (line.startsWith('\\gla')) gla = line.replace(/^\\gla\s*/, '');
    else if (line.startsWith('\\glb')) glb = line.replace(/^\\glb\s*/, '');
    else if (line.startsWith('\\glc')) glc = line.replace(/^\\glc\s*/, '');
    else if (line.startsWith('\\ft')) ft = line.replace(/^\\ft\s*/, '');
  }

  // Auto-extract leading example number like "(2) ..." from \ex if \num wasn't set
  if (!num && ex) {
    const numMatch = ex.match(/^(\(\d+[a-z]?\))\s+([\s\S]+)$/);
    if (numMatch) {
      num = numMatch[1];
      ex = numMatch[2];
    }
  }

  const glaTokens = gla ? gla.split(/\s+/) : [];
  const glbTokens = glb ? glb.split(/\s+/) : [];
  const glcTokens = glc ? parseGlcTokens(glc) : [];

  const aligned =
    glaTokens.length > 0 &&
    glaTokens.length === glbTokens.length &&
    glaTokens.length === glcTokens.length;

  return { num, ex, glaTokens, glbTokens, glcTokens, ft, aligned };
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
  const [showRaw, setShowRaw] = useState(false);
  const [copied, setCopied] = useState(false);

  const parsed = parseGlossContent(code);
  const displayNum = exampleNumber || parsed.num;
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

  return (
    <div
      className="my-2.5 rounded-2xl border overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Subtle Utility Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 ${
          compactHeader ? 'py-1.5' : 'py-2'
        } border-b text-[11px]`}
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2 font-medium">
          <Languages className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span style={{ color: 'var(--text-secondary)' }}>萊比錫逐詞標註 · Leipzig Gloss</span>
          {maxCols > 0 && (
            <span
              className="px-1.5 py-0.5 rounded-full text-[10px] font-mono whitespace-nowrap"
              style={{
                backgroundColor: parsed.aligned ? 'rgba(52, 211, 153, 0.12)' : 'var(--accent-soft)',
                color: parsed.aligned ? 'var(--emerald)' : 'var(--accent)',
              }}
            >
              {parsed.aligned ? `✓ ${maxCols} 詞精確對齊` : `${maxCols} 詞項`}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:opacity-85 transition cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            title="切換 Obsidian 相容 ```gloss 原始語法"
          >
            <Code2 className="w-3 h-3" />
            <span>{showRaw ? '萊比錫排版' : '原始碼'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md hover:opacity-85 transition cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            title="複製 Obsidian ```gloss 程式碼塊"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? '已複製' : '複製 Gloss'}</span>
          </button>
        </div>
      </div>

      {showRaw ? (
        <pre
          className="p-4 text-xs overflow-x-auto m-0 leading-relaxed"
          style={{
            fontFamily: 'var(--font-mono)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          {`\`\`\`gloss\n${code.trim()}\n\`\`\``}
        </pre>
      ) : (
        <div className="px-5 py-4 sm:px-6 sm:py-5 space-y-5">
          {/* Example Number + Full Proofread Original Line (\ex) */}
          {parsed.ex && (
            <div className="flex items-baseline gap-3.5">
              {displayNum && (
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
            <div className={`leipzig-gloss-grid ${displayNum ? 'pl-7 sm:pl-8' : ''}`}>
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
            <div className={`leipzig-ft ${displayNum ? 'pl-7 sm:pl-8' : ''}`}>
              {parsed.ft}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
