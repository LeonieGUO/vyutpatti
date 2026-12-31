import type { AncientBookColumn } from './ancientBookService.js';
import { escapeTexPlain, formatMultiscriptTex } from './manuscriptTexFormatters.js';

function renderVerticalCharStack(text: string, subText?: string, includeSubText = true): string {
  const chars = [...(text || '')].filter((ch) => !/\s/.test(ch));
  const stackLines = chars.map((ch) => formatMultiscriptTex(ch));
  if (includeSubText && subText && subText.trim()) {
    const subChars = [...subText.trim()].filter((ch) => !/\s/.test(ch));
    if (subChars.length > 0) {
      stackLines.push(`{\\scriptsize\\color{vyutpattiMuted}---}`);
      for (const ch of subChars.slice(0, 28)) {
        stackLines.push(`{\\scriptsize\\color{vyutpattiMuted}${formatMultiscriptTex(ch)}}`);
      }
      if (subChars.length > 28) {
        stackLines.push(`{\\scriptsize\\color{vyutpattiMuted}\\vdots}`);
      }
    }
  }
  if (stackLines.length === 0) return '';
  return `\\begin{tabular}[t]{@{}c@{}}\n      ${stackLines.join(' \\\\\n      ')}\n    \\end{tabular}`;
}

export function renderVerticalColumnsTableTex(
  cols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  sectionLabel: string,
  includeSubText: boolean,
): string {
  if (cols.length === 0) return '';
  const visualLtr = [...cols].toReversed();
  const colSpec = visualLtr.map(() => 'c').join('|');
  const headerCells = visualLtr.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`);
  const bodyCells = visualLtr.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText));
  return [
    sectionLabel ? `% ${sectionLabel} (visual right-to-left)` : '% Vertical columns (visual right-to-left)',
    '\\begin{center}',
    '\\resizebox{\\ifdim\\width>\\textwidth\\textwidth\\else\\width\\fi}{!}{%',
    `\\begin{tabular}{|${colSpec}|}`,
    '\\hline',
    `${headerCells.join(' & ')} \\\\`,
    '\\hline',
    `  ${bodyCells.join(' &\n  ')} \\\\`,
    '\\hline',
    '\\end{tabular}%',
    '}',
    '\\end{center}',
  ].join('\n');
}

function renderWoodblockBanxinCell(runningTitle: string, folioLabel: string): string {
  const titleChars = [...(runningTitle || '').replace(/\s+/g, '')].slice(0, 14);
  const labelChars = [...`第${folioLabel}葉`];
  const lines: string[] = [];
  for (const ch of titleChars) {
    lines.push(`{\\scriptsize\\color{vyutpattiRule}${formatMultiscriptTex(ch)}}`);
  }
  lines.push(`{\\color{vyutpattiRule}\\rule{0.75em}{2.2pt}}`);
  lines.push(`{\\scriptsize\\color{vyutpattiRule}$\\blacktriangledown$}`);
  lines.push(`\\rule{0pt}{1.1em}`);
  for (const ch of labelChars) {
    lines.push(`{\\scriptsize\\color{vyutpattiRule}${formatMultiscriptTex(ch)}}`);
  }
  lines.push(`\\rule{0pt}{1.1em}`);
  lines.push(`{\\scriptsize\\color{vyutpattiRule}$\\blacktriangle$}`);
  lines.push(`{\\color{vyutpattiRule}\\rule{0.75em}{2.2pt}}`);
  return `\\begin{tabular}[t]{@{}c@{}}\n      ${lines.join(' \\\\\n      ')}\n    \\end{tabular}`;
}

export function renderWoodblockSpreadTex(
  rightCols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  leftCols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  runningTitle: string,
  folioLabel: string,
  includeSubText: boolean,
): string {
  const hasBoth = rightCols.length > 0 && leftCols.length > 0;
  const combineSpread = hasBoth && rightCols.length + leftCols.length <= 16;

  const wrapDoubleBorder = (innerTabular: string, comment: string) =>
    [
      `% ${comment}`,
      '\\begin{center}',
      '\\resizebox{\\ifdim\\width>\\textwidth\\textwidth\\else\\width\\fi}{!}{%',
      '{\\fboxsep=2.6pt\\fboxrule=1.1pt\\fcolorbox{vyutpattiRule}{white}{%',
      '\\fboxsep=1.4pt\\fboxrule=0.45pt\\fcolorbox{vyutpattiRule}{white}{%',
      '\\arrayrulecolor{vyutpattiRule}%',
      innerTabular,
      '}}}%',
      '}',
      '\\end{center}',
    ].join('\n');

  if (combineSpread) {
    const leftVisual = [...leftCols].toReversed();
    const rightVisual = [...rightCols].toReversed();
    const colSpec = [
      leftVisual.map(() => 'c').join('|'),
      'c',
      rightVisual.map(() => 'c').join('|'),
    ].join('||');
    const headerCells = [
      ...leftVisual.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`),
      `{\\scriptsize\\color{vyutpattiRule}版心}`,
      ...rightVisual.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`),
    ];
    const bodyCells = [
      ...leftVisual.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText)),
      renderWoodblockBanxinCell(runningTitle, folioLabel),
      ...rightVisual.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText)),
    ];
    const tab = [
      `\\begin{tabular}{${colSpec}}`,
      `${headerCells.join(' & ')} \\\\`,
      '\\hline',
      `  ${bodyCells.join(' &\n  ')} \\\\`,
      '\\end{tabular}%',
    ].join('\n');
    return wrapDoubleBorder(tab, `Woodblock Folio ${folioLabel} Full Spread (Left b || Banxin || Right a)`);
  }

  const parts: string[] = [];
  const renderHalf = (
    cols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
    halfTitle: string,
  ) => {
    if (cols.length === 0) return;
    const visual = [...cols].toReversed();
    const colSpec = visual.map(() => 'c').join('|');
    const headerCells = visual.map((c) => `{\\scriptsize\\ttfamily\\color{vyutpattiMuted} ${escapeTexPlain(c.label || '')}}`);
    const bodyCells = visual.map((c) => renderVerticalCharStack(c.text, c.subText, includeSubText));
    const tab = [
      `\\begin{tabular}{${colSpec}}`,
      `${headerCells.join(' & ')} \\\\`,
      '\\hline',
      `  ${bodyCells.join(' &\n  ')} \\\\`,
      '\\end{tabular}%',
    ].join('\n');
    if (halfTitle) parts.push(`\\subsection*{${formatMultiscriptTex(halfTitle)}}`);
    parts.push(wrapDoubleBorder(tab, `Woodblock Folio ${folioLabel} ${halfTitle}`));
  };

  if (hasBoth) {
    renderHalf(rightCols, '右半葉（a面）');
    renderHalf(leftCols, '左半葉（b面）');
  } else {
    renderHalf([...rightCols, ...leftCols], '');
  }
  return parts.join('\n\n');
}

export function renderHorizontalColumnsTex(
  cols: Array<Pick<AncientBookColumn, 'label' | 'text' | 'subText'>>,
  sectionLabel: string,
  includeSubText: boolean,
): string {
  if (cols.length === 0) return '';
  const rows = cols.map((c, idx) => {
    const lbl = escapeTexPlain(c.label || String(idx + 1));
    const main = formatMultiscriptTex((c.text || '').trim());
    const sub =
      includeSubText && c.subText && c.subText.trim()
        ? `\\newline{\\small\\color{vyutpattiMuted}（${formatMultiscriptTex(c.subText.trim())}）}`
        : '';
    return `  {\\ttfamily\\small\\color{vyutpattiMuted} ${lbl}} & ${main}${sub} \\\\`;
  });
  return [
    sectionLabel ? `% ${sectionLabel} (horizontal critical transcription)` : '% Horizontal critical transcription',
    '\\begin{longtable}{@{}r p{0.84\\textwidth}@{}}',
    '\\toprule',
    '{\\small\\bfseries 列號} & {\\small\\bfseries 錄文} \\\\',
    '\\midrule',
    '\\endhead',
    ...rows,
    '\\bottomrule',
    '\\end{longtable}',
  ].join('\n');
}
