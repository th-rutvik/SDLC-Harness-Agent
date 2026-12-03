import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { Mermaid } from './Mermaid.js';

const components: Components = {
  code({ className, children }) {
    const language = /language-(\w+)/.exec(className ?? '')?.[1];
    const text = (typeof children === 'string' ? children : '').replace(/\n$/, '');
    if (language === 'mermaid') return <Mermaid source={text} />;
    return <code className={className}>{children}</code>;
  },
  table({ children }) {
    return (
      <div className="overflow-x-auto">
        <table>{children}</table>
      </div>
    );
  },
};

/** GitHub-flavored Markdown with Mermaid blocks. Raw HTML in the source is not rendered. */
export function Markdown({ source }: Readonly<{ source: string }>) {
  return (
    <div className="markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
