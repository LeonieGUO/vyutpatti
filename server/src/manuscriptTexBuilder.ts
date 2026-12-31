import {
  buildFontFallbackChain,
  computeTexStats,
  convertGlossMarkdownToLatex,
  formatMultiscriptTex,
  isTibetanCp,
  resolveFontPreset,
  type ManuscriptTexBorderTheme,
  type ManuscriptTexExportOptions,
  type ManuscriptTexExportStats,
  type ManuscriptTexLayoutStyle,
} from './manuscriptTexFormatters.js';
import {
  renderHorizontalColumnsTex,
  renderVerticalColumnsTableTex,
  renderWoodblockSpreadTex,
} from './manuscriptTexLayouts.js';

export function buildManuscriptCollationTexWithMeta(opts: ManuscriptTexExportOptions): {
  tex: string;
  stats: ManuscriptTexExportStats;
} {
  const glossPkg: 'expex' | 'gb4e' = opts.glossPkg === 'gb4e' ? 'gb4e' : 'expex';
  const layoutStyle: ManuscriptTexLayoutStyle =
    opts.layoutStyle === 'table' || opts.layoutStyle === 'horizontal' || opts.layoutStyle === 'leipzig'
      ? opts.layoutStyle
      : 'woodblock';
  const borderTheme: ManuscriptTexBorderTheme =
    opts.borderTheme === 'red' || opts.borderTheme === 'bamboo' ? opts.borderTheme : 'black';
  const includeSubText = opts.includeSubText !== false;
  const showExampleHeader = opts.showExampleHeader !== false;
  const pageBreakPerFolio =
    typeof opts.pageBreakPerFolio === 'boolean' ? opts.pageBreakPerFolio : layoutStyle !== 'leipzig';
  const effectiveIncludeGlosses = layoutStyle === 'leipzig' ? true : Boolean(opts.includeGlosses);
  const standalone = opts.standalone !== false;
  const fonts = resolveFontPreset(opts.fontPreset || 'auto', {
    mainFont: opts.mainFont,
    cjkFont: opts.cjkFont,
    tangutFont: opts.tangutFont,
  });

  const entryMap = new Map<string, { glossMarkdown: string; location?: string }>();
  for (const e of opts.glossEntries || []) {
    if (e && e.key) entryMap.set(e.key, e);
  }

  const folios =
    opts.scope === 'folio' && typeof opts.folioNumber === 'number'
      ? opts.book.folios.filter((f) => f.folioNumber === opts.folioNumber)
      : opts.book.folios;
  const targetFolios = folios.length > 0 ? folios : opts.book.folios.slice(0, 1);

  const runningTitle = opts.book.runningTitle || opts.book.title;
  const folioSections: string[] = [];
  const emittedGlobalKeys = new Set<string>();
  let totalColumns = 0;
  let totalGlossBlocks = 0;

  for (const folio of targetFolios) {
    const parts: string[] = [];
    const heading = `第 ${folio.folioLabel} 葉${folio.section ? ` · ${folio.section}` : ''}`;
    parts.push(`\\section*{${formatMultiscriptTex(heading)}}`);

    const rightCols = opts.halfFilter === 'left' ? [] : folio.rightHalf || [];
    const leftCols = opts.halfFilter === 'right' ? [] : folio.leftHalf || [];
    totalColumns += rightCols.length + leftCols.length;

    if (layoutStyle === 'horizontal') {
      if (rightCols.length > 0 && leftCols.length > 0) {
        parts.push('\\subsection*{右半葉（a面）}');
        parts.push(renderHorizontalColumnsTex(rightCols, `Folio ${folio.folioLabel} Right Half (a)`, includeSubText));
        parts.push('\\subsection*{左半葉（b面）}');
        parts.push(renderHorizontalColumnsTex(leftCols, `Folio ${folio.folioLabel} Left Half (b)`, includeSubText));
      } else {
        const allCols = [...rightCols, ...leftCols];
        if (allCols.length > 0) {
          parts.push(renderHorizontalColumnsTex(allCols, `Folio ${folio.folioLabel}`, includeSubText));
        }
      }
    } else if (layoutStyle === 'table') {
      if (rightCols.length > 0 && leftCols.length > 0) {
        parts.push('\\subsection*{右半葉（a面）}');
        parts.push(renderVerticalColumnsTableTex(rightCols, `Folio ${folio.folioLabel} Right Half (a)`, includeSubText));
        parts.push('\\subsection*{左半葉（b面）}');
        parts.push(renderVerticalColumnsTableTex(leftCols, `Folio ${folio.folioLabel} Left Half (b)`, includeSubText));
      } else {
        const allCols = [...rightCols, ...leftCols];
        if (allCols.length > 0) {
          parts.push(renderVerticalColumnsTableTex(allCols, `Folio ${folio.folioLabel}`, includeSubText));
        }
      }
    } else if (layoutStyle === 'woodblock') {
      const spreadTex = renderWoodblockSpreadTex(rightCols, leftCols, runningTitle, folio.folioLabel, includeSubText);
      if (spreadTex) parts.push(spreadTex);
    }

    if (effectiveIncludeGlosses && entryMap.size > 0) {
      const seenKeys = new Set<string>();
      const glossBlocks: string[] = [];
      for (const col of [...rightCols, ...leftCols]) {
        for (const k of col.entryKeys || []) {
          if (!k || seenKeys.has(k)) continue;
          seenKeys.add(k);
          emittedGlobalKeys.add(k);
          const hit = entryMap.get(k);
          if (hit?.glossMarkdown) {
            const converted = convertGlossMarkdownToLatex(hit.glossMarkdown, glossPkg, {
              showExampleHeader,
              fallbackLabel: col.label || `葉${folio.folioLabel}`,
            });
            if (converted.tex) {
              glossBlocks.push(converted.tex);
              totalGlossBlocks += converted.count;
            }
          }
        }
      }
      if (glossBlocks.length > 0) {
        if (layoutStyle !== 'leipzig') parts.push('\\subsection*{萊比錫逐詞標註}');
        parts.push(glossBlocks.join('\n\n'));
      } else if (layoutStyle === 'leipzig') {
        parts.push('{\\small\\color{vyutpattiMuted}（本葉尚未連結萊比錫標註條目）}');
      }
    }

    folioSections.push(parts.join('\n\n'));
  }

  if (layoutStyle === 'leipzig' && opts.scope === 'book' && (opts.glossEntries?.length || 0) > 0) {
    const extraBlocks: string[] = [];
    for (const e of opts.glossEntries || []) {
      if (!e?.key || emittedGlobalKeys.has(e.key)) continue;
      emittedGlobalKeys.add(e.key);
      if (e.glossMarkdown) {
        const converted = convertGlossMarkdownToLatex(e.glossMarkdown, glossPkg, {
          showExampleHeader,
          fallbackLabel: e.location || e.key,
        });
        if (converted.tex) {
          extraBlocks.push(converted.tex);
          totalGlossBlocks += converted.count;
        }
      }
    }
    if (extraBlocks.length > 0) {
      folioSections.push(['\\section*{其餘語料條目}', extraBlocks.join('\n\n')].join('\n\n'));
    }
  }

  const bodyContent = folioSections.join(pageBreakPerFolio ? '\n\n\\newpage\n\n' : '\n\n\\medskip\n\n');
  const needsTibetan = [...bodyContent, opts.book.title, opts.book.subtitle || ''].some((ch) =>
    isTibetanCp(ch.codePointAt(0) || 0),
  );
  const ruleColorHex =
    borderTheme === 'red' ? 'A83227' : borderTheme === 'bamboo' ? '3B5B46' : '242424';

  const titleParts = [formatMultiscriptTex(opts.book.title)];
  if (opts.book.tangutTitle) {
    titleParts.push(`\\\\[0.35em]{\\large ${formatMultiscriptTex(opts.book.tangutTitle)}}`);
  }
  const subtitleBits = [opts.book.subtitle, opts.book.citation].filter(Boolean) as string[];
  const authorLine = subtitleBits.length > 0 ? formatMultiscriptTex(subtitleBits.join(' · ')) : '';

  if (!standalone) {
    const fragment = [
      `% Vyutpatti XeLaTeX Fragment (${layoutStyle}, ${glossPkg})`,
      '% Required packages in your host document: fontspec, xeCJK, graphicx, array, booktabs, longtable, amssymb, [table]xcolor, ' +
        (glossPkg === 'gb4e' ? 'gb4e (with \\noautomath)' : 'expex'),
      `% Color definitions: \\definecolor{vyutpattiRule}{HTML}{${ruleColorHex}} \\definecolor{vyutpattiMuted}{HTML}{595E66}`,
      '',
      bodyContent,
      '',
    ].join('\n');
    return {
      tex: fragment,
      stats: computeTexStats(fragment, targetFolios.length, totalColumns, totalGlossBlocks),
    };
  }

  const preambleLines = [
    '% !TEX program = xelatex',
    '% Generated by Vyutpatti Plate Collation Workbench (Publication-Grade XeLaTeX)',
    `% Style: ${layoutStyle} | Gloss Package: ${glossPkg} | Font Preset: ${opts.fontPreset || 'auto'}`,
    '\\documentclass[11pt,a4paper]{article}',
    '\\usepackage[margin=1.8cm]{geometry}',
    '\\usepackage{fontspec}',
    '\\usepackage{xeCJK}',
    '\\usepackage{graphicx}',
    '\\usepackage{array}',
    '\\usepackage{booktabs}',
    '\\usepackage{longtable}',
    '\\usepackage{amssymb}',
    '\\usepackage[table]{xcolor}',
    '',
    `\\definecolor{vyutpattiRule}{HTML}{${ruleColorHex}}`,
    '\\definecolor{vyutpattiMuted}{HTML}{595E66}',
    '',
    buildFontFallbackChain(fonts.mainPrimary, fonts.mainFallbacks, (f) => `\\setmainfont{${f}}`),
    buildFontFallbackChain(fonts.cjkPrimary, fonts.cjkFallbacks, (f) => `\\setCJKmainfont{${f}}`),
    buildFontFallbackChain(
      fonts.tangutPrimary,
      fonts.tangutFallbacks,
      (f) => `\\newfontfamily\\tangutfont{${f}}`,
      '\\newcommand{\\tangutfont}{}',
    ),
  ];

  if (needsTibetan) {
    preambleLines.push(
      buildFontFallbackChain(
        'Qomolangma-Betsu',
        ['Qomolangma-Uchen Sarchen', 'Noto Serif Tibetan', 'Kailasa', 'BabelStone Tibetan'],
        (f) => `\\newfontfamily\\tibetanfont[Script=Tibetan]{${f}}`,
        '\\newcommand{\\tibetanfont}{}',
      ),
    );
  }

  preambleLines.push(
    '',
    glossPkg === 'expex'
      ? '\\usepackage{expex}\n\\lingset{everygla=\\normalsize, everyglb=\\small\\itshape, everyglc=\\small, glhangstyle=normal}'
      : '\\usepackage{gb4e}\n\\noautomath',
    '',
    '\\setlength{\\parskip}{0.45em}',
    '\\setlength{\\parindent}{0pt}',
    '\\renewcommand{\\arraystretch}{1.12}',
    `\\title{${titleParts.join('')}}`,
    `\\author{${authorLine}}`,
    '\\date{}',
  );

  const tex = [
    preambleLines.join('\n'),
    '',
    '\\begin{document}',
    '\\maketitle',
    bodyContent,
    '\\end{document}',
    '',
  ].join('\n');

  return {
    tex,
    stats: computeTexStats(tex, targetFolios.length, totalColumns, totalGlossBlocks),
  };
}

export function buildManuscriptCollationTex(opts: ManuscriptTexExportOptions): string {
  return buildManuscriptCollationTexWithMeta(opts).tex;
}
