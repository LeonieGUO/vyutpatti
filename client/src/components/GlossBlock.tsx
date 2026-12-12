import { useState } from 'react';
import { Check, Code2, Copy, Languages } from 'lucide-react';

interface ParsedGloss {
  ex: string;
  glaTokens: string[];
  glbTokens: string[];
  glcTokens: string[];
  ft: string;
  aligned: boolean;
}

function parseGlcTokens(raw: string): string[] {
  const bracketMatches = raw.match(/\[[^\]]*\]/g);
  if (bracketMatches && bracketMatches.length > 0) {
    return bracketMatches.map((m) => m.slice(1, -1).trim());
  }
  return raw.trim() ? raw.trim().split(/\s+/) : [];
}

function parseGlossContent(raw: string): ParsedGloss {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let ex = '';
  let gla = '';
  let glb = '';
  let glc = '';
  let ft = '';

  for (const line of lines) {
    if (line.startsWith('\\ex')) ex = line.replace(/^\\ex\s*/, '');
    else if (line.startsWith('\\gla')) gla = line.replace(/^\\gla\s*/, '');
    else if (line.startsWith('\\glb')) glb = line.replace(/^\\glb\s*/, '');
    else if (line.startsWith('\\glc')) glc = line.replace(/^\\glc\s*/, '');
    else if (line.startsWith('\\ft')) ft = line.replace(/^\\ft\s*/, '');
  }

  const glaTokens = gla ? gla.split(/\s+/) : [];
  const glbTokens = glb ? glb.split(/\s+/) : [];
  const glcTokens = glc ? parseGlcTokens(glc) : [];

  const aligned =
    glaTokens.length > 0 &&
    glaTokens.length === glbTokens.length &&
    glaTokens.length === glcTokens.length;

  return { ex, glaTokens, glbTokens, glcTokens, ft, aligned };
}

export function GlossBlock({ code }: { code: string }) {
  const [showRaw, setShowRaw] = useState(false);
  const [copied, setCopied] = useState(false);

  const parsed = parseGlossContent(code);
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
      className="my-2 rounded-2xl border overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 border-b text-xs"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="flex flex-wrap items-center gap-2 font-medium">
          <Languages className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="whitespace-nowrap">原典逐詞對照 · Interlinear Gloss</span>
          {maxCols > 0 && (
            <span
              className="px-1.5 py-0.5 rounded text-[11px] whitespace-nowrap"
              style={{
                backgroundColor: parsed.aligned ? 'var(--gold-soft)' : 'var(--accent-soft)',
                color: parsed.aligned ? 'var(--gold)' : 'var(--accent)',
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
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:opacity-85 transition cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            title="切換 Obsidian 原始 ```gloss 語法"
          >
            <Code2 className="w-3 h-3" />
            <span>{showRaw ? '表格視圖' : '原始碼'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:opacity-85 transition cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
            title="複製 Obsidian ```gloss 程式碼塊"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? '已複製' : '複製 Gloss'}</span>
          </button>
        </div>
      </div>

      {showRaw ? (
        <pre
          className="p-3.5 text-xs overflow-x-auto m-0 leading-relaxed"
          style={{
            fontFamily: 'var(--font-mono)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          {`\`\`\`gloss\n${code.trim()}\n\`\`\``}
        </pre>
      ) : (
        <div className="p-4 space-y-3.5">
          {/* Original Script Line (\ex) */}
          {parsed.ex && (
            <div
              className="pb-2.5 border-b text-xl leading-relaxed script-safe"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {parsed.ex}
            </div>
          )}

          {/* Aligned Token Grid */}
          {maxCols > 0 && (
            <div className="flex flex-wrap gap-x-3 gap-y-3.5">
              {Array.from({ length: maxCols }).map((_, idx) => (
                <div
                  key={idx}
                  className="inline-flex flex-col rounded-xl px-3 py-2 border min-w-[3.4rem]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="text-lg leading-snug font-normal script-safe"
                    style={{
                      color: 'var(--text-primary)',
                    }}
                  >
                    {parsed.glaTokens[idx] || '—'}
                  </span>
                  <span
                    className="text-xs italic mt-0.5 script-safe"
                    style={{
                      color: 'var(--accent)',
                    }}
                  >
                    {parsed.glbTokens[idx] || '—'}
                  </span>
                  <span
                    className="text-[11px] mt-1 pt-1 border-t leading-snug"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      fontFamily: 'var(--font-ui)',
                    }}
                  >
                    {parsed.glcTokens[idx] || '—'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Free Translation (\ft) */}
          {parsed.ft && (
            <div
              className="pt-2.5 border-t text-sm leading-relaxed"
              style={{
                borderColor: 'var(--border-subtle)',
                fontFamily: 'var(--font-zh-stack)',
                color: 'var(--text-primary)',
              }}
            >
              <span
                className="inline-block text-[11px] font-sans font-medium px-1.5 py-0.5 rounded mr-2 align-middle"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
              >
                譯文
              </span>
              {parsed.ft}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
