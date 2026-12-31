import { useMemo, useRef } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Moon,
  Sun,
} from 'lucide-react';
import type { ConlluSentence, ConlluToken } from '../types';

interface DependencyTreeSvgProps {
  sentence: ConlluSentence;
  highlightedTokenIds?: Record<number, string>;
}

const UPOS_COLORS: Record<string, { dark: string; light: string }> = {
  VERB: { dark: '#f59e0b', light: '#b45309' },
  NOUN: { dark: '#60a5fa', light: '#1d4ed8' },
  PROPN: { dark: '#38bdf8', light: '#0369a1' },
  ADJ: { dark: '#c084fc', light: '#7e22ce' },
  ADP: { dark: '#34d399', light: '#047857' },
  ADV: { dark: '#f472b6', light: '#be185d' },
  PRON: { dark: '#2dd4bf', light: '#0f766e' },
  DET: { dark: '#a78bfa', light: '#6d28d9' },
  AUX: { dark: '#fb923c', light: '#c2410c' },
  PART: { dark: '#facc15', light: '#a16207' },
  NUM: { dark: '#818cf8', light: '#4338ca' },
  CCONJ: { dark: '#fb7185', light: '#be123c' },
  SCONJ: { dark: '#fb7185', light: '#be123c' },
  PUNCT: { dark: '#71717a', light: '#71717a' },
};

function getDeprelColor(baseDeprel: string, paperMode: boolean): string {
  if (baseDeprel === 'root') return paperMode ? '#b45309' : '#f59e0b';
  if (baseDeprel === 'nsubj' || baseDeprel === 'csubj') return paperMode ? '#1d4ed8' : '#60a5fa';
  if (baseDeprel === 'obj' || baseDeprel === 'iobj') return paperMode ? '#047857' : '#34d399';
  if (baseDeprel === 'obl' || baseDeprel === 'case') return paperMode ? '#0f766e' : '#2dd4bf';
  if (baseDeprel === 'amod' || baseDeprel === 'nmod' || baseDeprel === 'det') {
    return paperMode ? '#7e22ce' : '#c084fc';
  }
  if (baseDeprel === 'advcl' || baseDeprel === 'acl' || baseDeprel === 'ccomp' || baseDeprel === 'xcomp') {
    return paperMode ? '#be185d' : '#f472b6';
  }
  if (baseDeprel === 'punct') return paperMode ? '#a1a1aa' : '#52525b';
  return paperMode ? '#475569' : '#94a3b8';
}

function escapeLatex(str: string): string {
  return str
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([#$%&_{}])/g, '\\$1')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/~/g, '\\textasciitilde{}');
}

function generateTikzDependency(sent: ConlluSentence): string {
  const forms = sent.tokens.map((t) => escapeLatex(t.form)).join(' \\& ');
  const translits = sent.tokens
    .map((t) => escapeLatex(t.translit || t.upos))
    .join(' \\& ');
  const glosses = sent.tokens
    .map((t) => escapeLatex((t.gloss || t.upos).split(/[;,]/)[0].slice(0, 18)))
    .join(' \\& ');

  const rootTok = sent.tokens.find((t) => t.head === 0);
  const edges = sent.tokens
    .filter((t) => t.head > 0)
    .map((t) => `  \\depedge{${t.head}}{${t.id}}{${escapeLatex(t.deprel)}}`)
    .join('\n');

  return [
    `% Vyutpatti UD Dependency Tree Export · ${sent.sentId}`,
    `% Requires: \\usepackage{tikz-dependency}`,
    `\\begin{dependency}[theme=simple]`,
    `  \\begin{deptext}[column sep=0.7em, row sep=0.25em]`,
    `    ${forms} \\\\`,
    `    ${translits} \\\\`,
    `    ${glosses} \\\\`,
    `  \\end{deptext}`,
    rootTok ? `  \\deproot{${rootTok.id}}{root}` : '',
    edges,
    `\\end{dependency}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function truncateGloss(gloss?: string, maxLen = 14): string {
  if (!gloss) return '';
  const first = gloss.split(/[;]/)[0].trim();
  return first.length > maxLen ? `${first.slice(0, maxLen - 1)}…` : first;
}

export function DependencyTreeSvg({
  sentence,
  highlightedTokenIds = {},
}: DependencyTreeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [st, setters] = useFieldState({
    paperMode: false, showTranslit: true, showGloss: true, showPunctArcs: false,
    selectedTokenId: null as number | null, hoveredTokenId: null as number | null, copiedMode: null as 'conllu' | 'latex' | null,
  });
  const { paperMode, showTranslit, showGloss, showPunctArcs, selectedTokenId, hoveredTokenId, copiedMode } = st;
  const { setPaperMode, setShowTranslit, setShowGloss, setShowPunctArcs, setSelectedTokenId, setHoveredTokenId, setCopiedMode } = setters;

  const tokens = sentence.tokens;
  const activeId = hoveredTokenId ?? selectedTokenId;

  // Compute non-overlapping arc layout
  const layout = useMemo(() => {
    const colWidths = tokens.map((t) => {
      const formW = Math.max(t.form.length * 16, 36);
      const transW = showTranslit && t.translit ? t.translit.length * 7.2 : 0;
      const glossW = showGloss && t.gloss ? truncateGloss(t.gloss, 13).length * 6.5 : 0;
      return Math.min(Math.max(formW, transW, glossW, 64), 118);
    });

    const gap = 14;
    const padX = 36;
    const centers: number[] = [];
    let x = padX;
    for (let i = 0; i < tokens.length; i++) {
      centers.push(x + colWidths[i] / 2);
      x += colWidths[i] + gap;
    }
    const totalWidth = Math.max(x - gap + padX, 460);

    const idToIdx = new Map<number, number>();
    tokens.forEach((t, idx) => idToIdx.set(t.id, idx));

    interface ArcItem {
      tok: ConlluToken;
      fromIdx: number;
      toIdx: number;
      span: number;
      level: number;
    }

    const rawArcs: ArcItem[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok.head === 0) continue;
      if (!showPunctArcs && tok.baseDeprel === 'punct') continue;
      const headIdx = idToIdx.get(tok.head);
      if (headIdx === undefined) continue;
      rawArcs.push({
        tok,
        fromIdx: headIdx,
        toIdx: i,
        span: Math.abs(i - headIdx),
        level: 1,
      });
    }

    // Greedy interval coloring by ascending span for clean non-overlapping levels
    rawArcs.sort((a, b) => a.span - b.span || Math.min(a.fromIdx, a.toIdx) - Math.min(b.fromIdx, b.toIdx));
    const levelIntervals: Array<Array<[number, number]>> = [];
    for (const arc of rawArcs) {
      const lo = Math.min(arc.fromIdx, arc.toIdx);
      const hi = Math.max(arc.fromIdx, arc.toIdx);
      let assigned = -1;
      for (let lvl = 0; lvl < levelIntervals.length; lvl++) {
        const overlaps = levelIntervals[lvl].some(([a, b]) => !(hi <= a || lo >= b));
        if (!overlaps) {
          assigned = lvl;
          break;
        }
      }
      if (assigned < 0) {
        assigned = levelIntervals.length;
        levelIntervals.push([]);
      }
      levelIntervals[assigned].push([lo, hi]);
      arc.level = assigned + 1;
    }

    const maxLevel = rawArcs.reduce((m, a) => Math.max(m, a.level), 1);
    const levelHeight = 34;
    const arcAreaHeight = Math.max(maxLevel * levelHeight + 52, 108);
    const baselineY = arcAreaHeight;
    const rowCount = 2 + (showTranslit ? 1 : 0) + (showGloss ? 1 : 0);
    const totalHeight = baselineY + 34 + rowCount * 22 + 16;

    return {
      colWidths,
      centers,
      totalWidth,
      totalHeight,
      baselineY,
      levelHeight,
      arcs: rawArcs,
      idToIdx,
    };
  }, [tokens, showTranslit, showGloss, showPunctArcs]);

  const handleDownloadSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sentence.sentId}-tree.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const img = new Image();
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    img.addEventListener('load', () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = layout.totalWidth * scale;
      canvas.height = layout.totalHeight * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(scale, scale);
        ctx.fillStyle = paperMode ? '#ffffff' : '#111115';
        ctx.fillRect(0, 0, layout.totalWidth, layout.totalHeight);
        ctx.drawImage(img, 0, 0);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${sentence.sentId}-tree-2x.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    });
    img.src = url;
  };

  const handleCopy = (mode: 'conllu' | 'latex') => {
    const content = mode === 'conllu' ? sentence.rawConllu : generateTikzDependency(sentence);
    void navigator.clipboard.writeText(content);
    setCopiedMode(mode);
    setTimeout(() => setCopiedMode((m) => (m === mode ? null : m)), 1800);
  };

  const selectedToken = tokens.find((t) => t.id === selectedTokenId) || null;
  const bgFill = paperMode ? '#ffffff' : '#111115';
  const textPrimary = paperMode ? '#111827' : '#f4f4f5';
  const textSecondary = paperMode ? '#4b5563' : '#a1a1aa';
  const textMuted = paperMode ? '#9ca3af' : '#71717a';
  const pillBg = paperMode ? '#ffffff' : '#18181d';

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaperMode((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition hover:bg-white/10 cursor-pointer"
            style={{
              backgroundColor: paperMode ? 'rgba(231, 201, 138, 0.16)' : 'rgba(255, 255, 255, 0.05)',
              color: paperMode ? 'var(--accent)' : 'var(--text-secondary)',
            }}
            title="切換論文白底出版配色或暗黑模式"
          >
            {paperMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{paperMode ? '論文白底模式' : '暗黑閱讀模式'}</span>
          </button>

          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={showTranslit}
              onChange={(e) => setShowTranslit(e.target.checked)}
              className="accent-[#e7c98a]"
            />
            <span>擬音 (LTranslit)</span>
          </label>
          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={showGloss}
              onChange={(e) => setShowGloss(e.target.checked)}
              className="accent-[#e7c98a]"
            />
            <span>詞義 (Gloss)</span>
          </label>
          <label className="inline-flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={showPunctArcs}
              onChange={(e) => setShowPunctArcs(e.target.checked)}
              className="accent-[#e7c98a]"
            />
            <span>標點弧線</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition hover:bg-white/10 cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }}
            title="下載可無損縮放的向量 SVG 句法樹，適合學術論文與簡報"
          >
            <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
            <span>匯出 SVG</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition hover:bg-white/10 cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }}
            title="下載 2× 高解析 PNG 論文配圖"
          >
            <ImageIcon className="w-3.5 h-3.5" style={{ color: '#60a5fa' }} />
            <span>匯出 PNG</span>
          </button>
          <button
            type="button"
            onClick={() => handleCopy('latex')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition hover:bg-white/10 cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }}
            title="複製 LaTeX tikz-dependency 程式碼"
          >
            {copiedMode === 'latex' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Code2 className="w-3.5 h-3.5" style={{ color: '#c084fc' }} />
            )}
            <span>{copiedMode === 'latex' ? '已複製 LaTeX' : 'LaTeX tikz'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleCopy('conllu')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition hover:bg-white/10 cursor-pointer"
            style={{ backgroundColor: 'rgba(255,255,255,0.06)', color: 'var(--text-primary)' }}
            title="複製標準 CoNLL-U 格式，可直接貼入 ArboratorGrew 或 ConlluEditor"
          >
            {copiedMode === 'conllu' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" style={{ color: '#34d399' }} />
            )}
            <span>{copiedMode === 'conllu' ? '已複製 CoNLL-U' : '複製 CoNLL-U'}</span>
          </button>
          <a
            href="https://arborator.grew.fr/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition hover:bg-white/10"
            style={{ backgroundColor: 'rgba(255,255,255,0.04)', color: 'var(--text-muted)' }}
            title="開啟 ArboratorGrew 線上依存句法標註平台"
          >
            <span>ArboratorGrew</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {/* Scrollable SVG Canvas */}
      <div
        className="w-full overflow-x-auto rounded-xl border"
        style={{
          backgroundColor: bgFill,
          borderColor: paperMode ? '#e5e7eb' : 'rgba(255, 255, 255, 0.08)',
        }}
      >
        <svg
          ref={svgRef}
          xmlns="http://www.w3.org/2000/svg"
          width={layout.totalWidth}
          height={layout.totalHeight}
          viewBox={`0 0 ${layout.totalWidth} ${layout.totalHeight}`}
          style={{ display: 'block', margin: '0 auto' }}
        >
          <rect x={0} y={0} width={layout.totalWidth} height={layout.totalHeight} fill={bgFill} />

          {/* Root drop line(s) */}
          {tokens
            .filter((t) => t.head === 0)
            .map((rootTok) => {
              const idx = layout.idToIdx.get(rootTok.id);
              if (idx === undefined) return null;
              const cx = layout.centers[idx];
              const col = getDeprelColor('root', paperMode);
              return (
                <g key={`root-${rootTok.id}`}>
                  <line
                    x1={cx}
                    y1={16}
                    x2={cx}
                    y2={layout.baselineY - 6}
                    stroke={col}
                    strokeWidth={1.8}
                    strokeDasharray="4 3"
                  />
                  <polygon
                    points={`${cx},${layout.baselineY - 2} ${cx - 4.5},${layout.baselineY - 10} ${cx + 4.5},${layout.baselineY - 10}`}
                    fill={col}
                  />
                  <rect
                    x={cx - 22}
                    y={6}
                    width={44}
                    height={18}
                    rx={9}
                    fill={pillBg}
                    stroke={col}
                    strokeWidth={1.2}
                  />
                  <text
                    x={cx}
                    y={18.5}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={700}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={col}
                  >
                    ROOT
                  </text>
                </g>
              );
            })}

          {/* Dependency Arcs */}
          {layout.arcs.map((arc) => {
            const x1 = layout.centers[arc.fromIdx];
            const x2 = layout.centers[arc.toIdx];
            const yBase = layout.baselineY;
            const yTop = yBase - arc.level * layout.levelHeight;
            const isRelated =
              activeId !== null &&
              (arc.tok.id === activeId || arc.tok.head === activeId);
            const isDimmed = activeId !== null && !isRelated;
            const col = getDeprelColor(arc.tok.baseDeprel, paperMode);
            const midX = (x1 + x2) / 2;
            const ctrlY = yTop - 6;

            // Compute arrow head angle at destination (x2, yBase)
            const dir = x2 > x1 ? -1 : 1;
            const labelText = arc.tok.deprel;
            const labelW = Math.max(labelText.length * 6.5 + 10, 28);

            return (
              <g
                key={`arc-${arc.tok.id}`}
                opacity={isDimmed ? 0.2 : 1}
                style={{ transition: 'opacity 140ms ease' }}
              >
                <path
                  d={`M ${x1} ${yBase - 2} C ${x1} ${ctrlY}, ${x2} ${ctrlY}, ${x2} ${yBase - 6}`}
                  fill="none"
                  stroke={col}
                  strokeWidth={isRelated ? 2.2 : 1.35}
                />
                <polygon
                  points={`${x2},${yBase - 2} ${x2 - 4 + dir * 1},${yBase - 10} ${x2 + 4 + dir * 1},${yBase - 10}`}
                  fill={col}
                />
                <rect
                  x={midX - labelW / 2}
                  y={yTop - 10}
                  width={labelW}
                  height={16}
                  rx={4}
                  fill={pillBg}
                  stroke={isRelated ? col : 'none'}
                  strokeWidth={isRelated ? 1 : 0}
                />
                <text
                  x={midX}
                  y={yTop + 1.5}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={isRelated ? 700 : 600}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill={col}
                >
                  {labelText}
                </text>
              </g>
            );
          })}

          {/* Token Columns */}
          {tokens.map((tok, idx) => {
            const cx = layout.centers[idx];
            const colW = layout.colWidths[idx];
            const uposCol = (UPOS_COLORS[tok.upos] || { dark: '#a1a1aa', light: '#475569' })[
              paperMode ? 'light' : 'dark'
            ];
            const matchRole = highlightedTokenIds[tok.id];
            const isSelected = selectedTokenId === tok.id;
            const isHovered = hoveredTokenId === tok.id;
            const yForm = layout.baselineY + 24;
            const yUpos = yForm + 20;
            const yTranslit = yUpos + 19;
            const yGloss = showTranslit ? yTranslit + 18 : yUpos + 19;

            return (
              <g
                key={`tok-${tok.id}`}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoveredTokenId(tok.id)}
                onMouseLeave={() => setHoveredTokenId(null)}
                onClick={() => setSelectedTokenId((prev) => (prev === tok.id ? null : tok.id))}
              >
                {(isSelected || isHovered || matchRole) && (
                  <rect
                    x={cx - colW / 2}
                    y={layout.baselineY + 2}
                    width={colW}
                    height={layout.totalHeight - layout.baselineY - 12}
                    rx={8}
                    fill={
                      matchRole
                        ? paperMode
                          ? 'rgba(217, 119, 6, 0.12)'
                          : 'rgba(231, 201, 138, 0.14)'
                        : paperMode
                          ? 'rgba(15, 23, 42, 0.06)'
                          : 'rgba(255, 255, 255, 0.06)'
                    }
                    stroke={
                      matchRole
                        ? paperMode
                          ? '#d97706'
                          : '#e7c98a'
                        : isSelected
                          ? uposCol
                          : 'none'
                    }
                    strokeWidth={1.2}
                  />
                )}

                {/* Token index & match role */}
                <text
                  x={cx}
                  y={layout.baselineY + 10}
                  textAnchor="middle"
                  fontSize={9}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill={matchRole ? (paperMode ? '#b45309' : '#e7c98a') : textMuted}
                >
                  {matchRole ? `${tok.id}·${matchRole}` : tok.id}
                </text>

                {/* Surface form (Tangut / Sanskrit / Tibetan / Chinese) */}
                <text
                  x={cx}
                  y={yForm + 4}
                  textAnchor="middle"
                  fontSize={19}
                  fontFamily="'Tangut N4694', 'BabelStone Tangut', 'Tiro Devanagari Sanskrit', 'Qomolangma-Ume', 'Charis SIL', serif"
                  fill={textPrimary}
                >
                  {tok.form}
                </text>

                {/* UPOS badge */}
                <text
                  x={cx}
                  y={yUpos + 4}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill={uposCol}
                >
                  {tok.upos}
                </text>

                {/* Transliteration / IPA */}
                {showTranslit && (
                  <text
                    x={cx}
                    y={yTranslit + 4}
                    textAnchor="middle"
                    fontSize={11.5}
                    fontFamily="'Charis SIL', 'Gentium Plus', serif"
                    fill={textSecondary}
                  >
                    {tok.translit || (tok.lemma !== tok.form ? tok.lemma : '')}
                  </text>
                )}

                {/* Gloss */}
                {showGloss && (
                  <text
                    x={cx}
                    y={yGloss + 4}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontFamily="'Charis SIL', system-ui, sans-serif"
                    fill={textMuted}
                  >
                    {truncateGloss(tok.gloss, 13)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Parallel Text Metadata Bar */}
      {(sentence.textLzh || sentence.textEn || sentence.textZh) && (
        <div
          className="rounded-xl px-3.5 py-2.5 text-xs space-y-1"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid rgba(255, 255, 255, 0.06)',
          }}
        >
          {sentence.textLzh && (
            <div>
              <span className="font-mono text-[10px] mr-2 px-1.5 py-0.5 rounded bg-white/5 text-amber-300">
                漢文平行對照
              </span>
              <span style={{ color: 'var(--text-primary)' }}>{sentence.textLzh}</span>
            </div>
          )}
          {sentence.textEn && (
            <div>
              <span className="font-mono text-[10px] mr-2 px-1.5 py-0.5 rounded bg-white/5 text-sky-300">
                EN
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>{sentence.textEn}</span>
            </div>
          )}
          {sentence.textZh && (
            <div>
              <span className="font-mono text-[10px] mr-2 px-1.5 py-0.5 rounded bg-white/5 text-emerald-300">
                ZH
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>{sentence.textZh}</span>
            </div>
          )}
        </div>
      )}

      {/* Selected Token CoNLL-U 10-Column Inspector */}
      {selectedToken && (
        <div
          className="rounded-xl px-4 py-3 text-xs flex flex-wrap items-center gap-x-5 gap-y-1.5"
          style={{
            backgroundColor: 'rgba(231, 201, 138, 0.07)',
            border: '1px solid rgba(231, 201, 138, 0.24)',
          }}
        >
          <span className="font-semibold text-amber-200 script-safe text-base">
            #{selectedToken.id} {selectedToken.form}
          </span>
          <span>
            <strong className="text-zinc-400">UPOS:</strong> {selectedToken.upos}
          </span>
          <span>
            <strong className="text-zinc-400">HEAD → DEPREL:</strong> #{selectedToken.head} —{' '}
            <code className="text-emerald-300">{selectedToken.deprel}</code>
          </span>
          {selectedToken.translit && (
            <span className="ipa-text">
              <strong className="text-zinc-400">LTranslit:</strong> {selectedToken.translit}
            </span>
          )}
          {selectedToken.gloss && (
            <span>
              <strong className="text-zinc-400">Gloss:</strong> {selectedToken.gloss}
            </span>
          )}
          {selectedToken.featsRaw !== '_' && (
            <span>
              <strong className="text-zinc-400">FEATS:</strong>{' '}
              <code className="text-purple-300">{selectedToken.featsRaw}</code>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
