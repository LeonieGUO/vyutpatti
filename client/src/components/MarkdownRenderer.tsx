import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { GlossBlock } from './GlossBlock';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export function MarkdownRenderer({ content, className = '' }: MarkdownRendererProps) {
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
          pre({ children }) {
            // If child is already our custom GlossBlock (rendered via code override), avoid extra <pre> wrapper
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
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
