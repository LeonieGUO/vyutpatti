import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useI18n } from '../i18n';

export interface ExportableGloss {
  num?: string;
  ex: string;
  tokens: Array<[string, string, string]>;
  ft: string;
}

type ExportFormat = 'obsidian' | 'latex' | 'typst' | 'txt';

function visualWidth(str: string): number {
  let w = 0;
  for (const ch of String(str || '')) {
    if (/^[\p{Mn}\p{Me}\p{Cf}]$/u.test(ch)) continue;
    const cp = ch.codePointAt(0) || 0;
    if (cp === 0x0f71 || (cp >= 0x0f72 && cp <= 0x0f84) || cp === 0x0f86 || cp === 0x0f87 || (cp >= 0x0f90 && cp <= 0x0fbc)) continue;
    const wide =
      (cp >= 0x17000 && cp <= 0x18aff) ||
      (cp >= 0x18d00 && cp <= 0x18d7f) ||
      cp === 0x16fe0 ||
      (cp >= 0x2e80 && cp <= 0x303e) ||
      (cp >= 0x3040 && cp <= 0xa4cf) ||
      (cp >= 0xac00 && cp <= 0xd7a3) ||
      (cp >= 0xf900 && cp <= 0xfaff) ||
      (cp >= 0xff01 && cp <= 0xff60) ||
      (cp >= 0x20000 && cp <= 0x3fffd);
    w += wide ? 2 : 1;
  }
  return w;
}

function tagSc(s: string): string {
  return s.replace(/\b([A-Z]{2,}[0-9]*)\b/g, '\\textsc{$1}');
}

function quoteTypstList(arr: string[]): string {
  return arr.map((s) => `"${String(s).replace(/"/g, '\\"')}"`).join(', ');
}

function padVisual(s: string, w: number): string {
  const dw = visualWidth(s);
  return dw >= w ? s : s + ' '.repeat(w - dw);
}

export function formatGlossExport(g: ExportableGloss, fmt: ExportFormat): string {
  const toks = g.tokens || [];
  if (fmt === 'obsidian') {
    const lines = ['```gloss'];
    if (g.num) lines.push(`\\num ${g.num}`);
    lines.push(`\\ex ${g.ex}`);
    lines.push(`\\gla ${toks.map((x) => x[0]).join(' ')}`);
    lines.push(`\\glb ${toks.map((x) => x[1]).join(' ')}`);
    lines.push(`\\glc ${toks.map((x) => x[2]).join(' ')}`);
    lines.push(`\\ft ${g.ft}`);
    lines.push('```');
    return lines.join('\n');
  }
  if (fmt === 'latex') {
    return [
      '\\ex',
      '\\begingl',
      `\\gla ${toks.map((x) => x[0]).join(' ')}//`,
      `\\glb ${toks.map((x) => x[1]).join(' ')}//`,
      `\\glc ${toks.map((x) => tagSc(x[2])).join(' ')}//`,
      `\\glft \`${g.ft}'//`,
      '\\endgl',
      '\\xe',
    ].join('\n');
  }
  if (fmt === 'typst') {
    return `#example((\n  source: (${quoteTypstList(toks.map((x) => x[0]))}),\n  transliteration: (${quoteTypstList(toks.map((x) => x[1]))}),\n  gloss: (${quoteTypstList(toks.map((x) => x[2]))}),\n  translation: "${String(g.ft).replace(/"/g, '\\"')}",\n))`;
  }
  const tiers = [
    toks.map((x) => String(x[0] || '')),
    toks.map((x) => String(x[1] || '')),
    toks.map((x) => String(x[2] || '').replace(/^\[(.*)\]$/, '$1')),
  ];
  const widths = toks.map((_, i) => Math.max(visualWidth(tiers[0][i]), visualWidth(tiers[1][i]), visualWidth(tiers[2][i])));
  const out: string[] = [];
  if (g.num) out.push(`[${g.num}]`);
  out.push(g.ex || tiers[0].join(''));
  for (const row of tiers) out.push(widths.map((w, i) => padVisual(row[i] || '', w)).join('  ').trimEnd());
  if (g.ft) out.push(`譯文：${g.ft}`);
  return out.join('\n');
}

export function StaticGlossExportBar({ gloss }: { gloss: ExportableGloss }) {
  const { t } = useI18n();
  const [copiedFmt, setCopiedFmt] = useState<ExportFormat | null>(null);
  if (!gloss.tokens.length) return null;

  const formats: Array<{ id: ExportFormat; label: string }> = [
    { id: 'obsidian', label: 'Obsidian' },
    { id: 'latex', label: 'LaTeX' },
    { id: 'typst', label: 'Typst' },
    { id: 'txt', label: t('對齊純文', 'Aligned TXT') },
  ];

  const handleCopy = async (fmt: ExportFormat) => {
    await navigator.clipboard.writeText(formatGlossExport(gloss, fmt));
    setCopiedFmt(fmt);
    setTimeout(() => setCopiedFmt(null), 1500);
  };

  return (
    <div className="flex flex-wrap items-center gap-1 pt-1 text-[10px]">
      <span style={{ color: 'var(--text-muted)' }}>{t('匯出標註：', 'Export:')}</span>
      {formats.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => void handleCopy(f.id)}
          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border cursor-pointer"
          style={{
            backgroundColor: copiedFmt === f.id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
            borderColor: copiedFmt === f.id ? 'var(--border-accent)' : 'var(--border-hairline)',
            color: copiedFmt === f.id ? 'var(--accent)' : 'var(--text-muted)',
          }}
        >
          {copiedFmt === f.id ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
          <span>{f.label}</span>
        </button>
      ))}
    </div>
  );
}
