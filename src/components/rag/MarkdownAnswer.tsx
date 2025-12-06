/**
 * MarkdownAnswer - Renders markdown-formatted LLM responses
 */
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownAnswerProps {
  content: string;
}

export function MarkdownAnswer({ content }: MarkdownAnswerProps) {
  return (
    <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:font-semibold prose-p:leading-relaxed prose-li:my-1">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Customize link styling
          a: ({ node, ...props }) => (
            <a
              {...props}
              className="text-primary hover:underline"
              target="_blank"
              rel="noopener noreferrer"
            />
          ),
          // Customize code block styling
          code: ({ node, inline, ...props }) => {
            if (inline) {
              return (
                <code
                  {...props}
                  className="bg-muted px-1.5 py-0.5 rounded text-sm font-mono"
                />
              );
            }
            return (
              <code
                {...props}
                className="block bg-muted p-3 rounded-md overflow-x-auto text-sm font-mono"
              />
            );
          },
          // Customize list styling
          ul: ({ node, ...props }) => (
            <ul {...props} className="list-disc pl-6 space-y-1" />
          ),
          ol: ({ node, ...props }) => (
            <ol {...props} className="list-decimal pl-6 space-y-1" />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
