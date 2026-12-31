import { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { GlossBlock } from './GlossBlock';
import { isSafeBareFootnoteMatch } from '../utils/readerHelpers';

interface MarkdownRendererProps {
  content: string;
  className?: string;
  knownNoteIds?: Set<string>;
  activeNoteId?: string | null;
  onFootnoteClick?: (noteId: string) => void;
}

const CIRCLED_NUM_MAP: Record<string, string> = {
  '①': '1', '②': '2', '③': '3', '④': '4', '⑤': '5',
  '⑥': '6', '⑦': '7', '⑧': '8', '⑨': '9', '⑩': '10',
  '⑪': '11', '⑫': '12', '⑬': '13', '⑭': '14', '⑮': '15',
  '⑯': '16', '⑰': '17', '⑱': '18', '⑲': '19', '⑳': '20',
};

const SUPERSCRIPT_DIGITS: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
};

/**
 * Rewrites inline footnote/endnote citation markers (`[^1]`, `[^e1]`, `[1]`, superscript `¹²`)
 * outside fenced/inline code blocks into safe internal `#vyutpatti-fn-<id>` links
 * so ReactMarkdown renders them as interactive superscript badges synced with the right-side Footnote box.
 */
function preprocessFootnoteRefs(markdown: string, knownNoteIds?: Set<string>): string {
  if (!markdown) return markdown;

  // Split by fenced code blocks and inline code spans so code/gloss blocks are never touched
  const segments = markdown.split(/(```[\s\S]*?```|`[^`\n]+`)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg; // inside code block / inline code

      // 1. Standard Markdown footnote refs `[^1]` or `[^e1]` (not followed by `:` definition)
      let out = seg.replace(/\[\^([A-Za-z0-9_*†‡-]+)\](?!:)/g, (_m, id: string) => {
        return `[${id}](#vyutpatti-fn-${encodeURIComponent(id)})`;
      });

      // 1b. Bare caret superscripts `^19`, `^e1` (common in PDF batch translations)
      out = out.replace(/(?<!\[)\^([A-Za-z]?\d{1,3})\b/g, (m, id: string) => {
        if (!knownNoteIds || knownNoteIds.size === 0 || knownNoteIds.has(id)) {
          return `[${id}](#vyutpatti-fn-${encodeURIComponent(id)})`;
        }
        return m;
      });

      // 2. If we have known footnote IDs in this document, also link `[1]`, Unicode superscripts `¹²`,
      //    circled numbers `①②`, and bare punctuation-attached PDF footnote digits (`.1`, `。1`, `”2`, `,3`, `1302,8`)
      if (knownNoteIds && knownNoteIds.size > 0) {
        out = out.replace(/(?<!\[)\[(\d{1,3})\](?![(:])/g, (m, num: string) => {
          if (knownNoteIds.has(num)) {
            return `[${num}](#vyutpatti-fn-${encodeURIComponent(num)})`;
          }
          return m;
        });

        out = out.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]{1,3}/g, (m) => {
          const ascii = Array.from(m)
            .map((ch) => SUPERSCRIPT_DIGITS[ch] ?? '')
            .join('');
          if (ascii && knownNoteIds.has(ascii)) {
            return `[${ascii}](#vyutpatti-fn-${encodeURIComponent(ascii)})`;
          }
          return m;
        });

        out = out.replace(/[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳]/g, (ch) => {
          const ascii = CIRCLED_NUM_MAP[ch];
          if (ascii && knownNoteIds.has(ascii)) {
            return `[${ascii}](#vyutpatti-fn-${encodeURIComponent(ascii)})`;
          }
          if (ascii && knownNoteIds.has(`e${ascii}`)) {
            return `[e${ascii}](#vyutpatti-fn-${encodeURIComponent(`e${ascii}`)})`;
          }
          return ch;
        });

        // 2d. Bare punctuation-attached PDF footnote digits (skip existing Markdown links `[...](...)`)
        const linkParts = out.split(/(\[[^\]]*\]\([^)]*\))/g);
        out = linkParts
          .map((part, pIdx) => {
            if (pIdx % 2 === 1) return part; // already a markdown link (e.g. `#vyutpatti-fn-` or URL)
            return part.replace(
              /(?<=[.,;:?!\u201d\u2019\)\]。，；：？！？」』）\*])(\d{1,3})(?=(?:\s|$|[.,;:?!，。；：、\u201d\u2019」』）\)\]]))/g,
              (m, num: string, offset: number, full: string) => {
                if (isSafeBareFootnoteMatch(full, offset, offset + num.length, num, knownNoteIds)) {
                  return `[${num}](#vyutpatti-fn-${encodeURIComponent(num)})`;
                }
                return m;
              },
            );
          })
          .join('');
      }

      return out;
    })
    .join('');
}

const PDF_INTERLINEAR_IPA_RE =
  /[¹²⁰³⁴⁵⁶⁷⁸⁹ɨəɣŋɲɳʈɖɕʑʂʐʔʕˑ̱̣̃ʰʷʲ‑-]\S*\s+\S*[¹²⁰³⁴⁵⁶⁷⁸⁹ɨəɣŋɲɳʈɖɕʑʂʐʔʕˑ̱̣̃]/;
const PDF_STRUCTURAL_START_RE =
  /^(?:#{1,6}\s|\||>|[-*+•◦▪▫▸]\s|\d+\.\s|\(\d+[a-z]?\)(?:\s|$)|[a-z]\.\s|(?:Table|Tab\.|表)\s*(?:\d+)?\s*[:：.]|(?:Cf\.|See\s|參考文獻[：:]|参考文献[：:]|參見[：:]|参见[：:])|[‘'“"「『]|https?:\/\/|\S+@\S+\.\S+)/i;

/**
 * Preserves intentional single `\n` line breaks inside structured academic paragraphs
 * (e.g., journal Table of Contents, editorial mastheads, verse stanzas, interlinear examples,
 * slide cover lines) while allowing broken mid-sentence PDF/PPT hard line wraps to reflow naturally
 * and leaving fenced code blocks, GFM tables, lists, headings, and blank-line breaks untouched.
 */
function preserveIntentionalLineBreaks(markdown: string): string {
  if (!markdown || !markdown.includes('\n')) return markdown;

  const segments = markdown.split(/(```[\s\S]*?```)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg; // never touch fenced code / gloss blocks
      const lines = seg.replace(/\r\n/g, '\n').split('\n');
      const out: string[] = [];
      for (let i = 0; i < lines.length; i += 1) {
        const cur = lines[i];
        const next = lines[i + 1];
        if (next === undefined) {
          out.push(cur);
          continue;
        }
        const curTrim = cur.trim();
        const nextTrim = next.trim();
        const isStructuralBreak =
          !curTrim ||
          !nextTrim ||
          /^#{1,6}\s/.test(curTrim) ||
          /^#{1,6}\s/.test(nextTrim) ||
          curTrim.startsWith('|') ||
          nextTrim.startsWith('|') ||
          curTrim.startsWith('>') ||
          nextTrim.startsWith('>') ||
          /^([-*_]){3,}$/.test(curTrim) ||
          /^([-*_]){3,}$/.test(nextTrim) ||
          /^([-*+]|\d+\.)\s/.test(nextTrim) ||
          / {2}$/.test(cur);

        if (isStructuralBreak) {
          out.push(cur);
          continue;
        }

        // Let mid-sentence PDF/PPT hard line wraps reflow smoothly instead of forcing ragged `<br>` tags
        const looksLikeHardWrappedProse =
          curTrim.length >= 44 &&
          !/[.!?。！？:：]$/.test(curTrim) &&
          !PDF_STRUCTURAL_START_RE.test(nextTrim) &&
          !PDF_INTERLINEAR_IPA_RE.test(curTrim) &&
          !PDF_INTERLINEAR_IPA_RE.test(nextTrim);

        out.push(looksLikeHardWrappedProse ? cur : `${cur}  `);
      }
      return out.join('\n');
    })
    .join('');
}

export function MarkdownRenderer({
  content,
  className = '',
  knownNoteIds,
  activeNoteId,
  onFootnoteClick,
}: MarkdownRendererProps) {
  const processedContent = useMemo(() => {
    const withBreaks = preserveIntentionalLineBreaks(content);
    return onFootnoteClick ? preprocessFootnoteRefs(withBreaks, knownNoteIds) : withBreaks;
  }, [content, knownNoteIds, onFootnoteClick]);

  return (
    <div className={`prose-scholar ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          code({ className: codeClass, children, ...props }) {
            const match = /language-(\w+)/.exec(codeClass || '');
            const lang = match?.[1]?.toLowerCase();
            const text = String(children).replace(/\n$/, '');

            if (lang === 'gloss') {
              return <GlossBlock code={text} />;
            }

            return (
              <code className={codeClass} {...props}>
                {children}
              </code>
            );
          },
          table({ children, ...props }) {
            return (
              <div className="scholar-table-wrap">
                <table {...props}>{children}</table>
              </div>
            );
          },
          th({ children, style, ...props }) {
            return (
              <th style={style} {...props}>
                {children}
              </th>
            );
          },
          td({ children, style, ...props }) {
            return (
              <td style={style} {...props}>
                {children}
              </td>
            );
          },
          pre({ children }) {
            if (
              children &&
              typeof children === 'object' &&
              'props' in (children as { props?: { className?: string } }) &&
              String((children as { props?: { className?: string } }).props?.className || '').includes(
                'language-gloss',
              )
            ) {
              return <>{children}</>;
            }
            return <pre>{children}</pre>;
          },
          a({ href, children }) {
            if (href && href.startsWith('#vyutpatti-fn-')) {
              const encodedId = href.slice('#vyutpatti-fn-'.length);
              let rawId = encodedId;
              try {
                rawId = decodeURIComponent(encodedId);
              } catch {
                // Keep literal fragment ID when malformed percent-encoding appears
              }
              const isEndnote = /^e\d+/i.test(rawId);
              const displayLabel = isEndnote ? `尾${rawId.slice(1)}` : rawId;
              const isSelected = activeNoteId === rawId;
              const hasDefinition = !knownNoteIds || knownNoteIds.size === 0 || knownNoteIds.has(rawId);

              return (
                <sup className="mx-0.5 inline-block align-super">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      onFootnoteClick?.(rawId);
                    }}
                    className="inline-flex items-center justify-center min-w-[1.15rem] h-[1.15rem] px-1 rounded-full text-[10px] font-mono font-semibold leading-none transition cursor-pointer border"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--accent)',
                            borderColor: 'var(--accent)',
                            color: '#09090b',
                            boxShadow: '0 0 10px rgba(231, 201, 138, 0.55)',
                          }
                        : hasDefinition
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              borderColor: 'rgba(231, 201, 138, 0.45)',
                              color: 'var(--accent)',
                            }
                          : {
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-muted)',
                            }
                    }
                    title={`點擊在右側同步檢視${isEndnote ? '尾注' : '頁下注'} [${displayLabel}] 及其翻譯`}
                  >
                    {displayLabel}
                  </button>
                </sup>
              );
            }

            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {processedContent}
      </ReactMarkdown>
    </div>
  );
}
