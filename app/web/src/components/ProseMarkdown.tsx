import { memo, useState, type ComponentPropsWithoutRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { Check, Copy } from "lucide-react";
import { cn } from "../lib/utils";

function CodeBlock({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<"code"> & { inline?: boolean }) {
  const [copied, setCopied] = useState(false);
  const raw = String(children ?? "").replace(/\n$/, "");
  const match = /language-([^\s]+)/.exec(className || "");
  const isBlock = Boolean(match) || raw.includes("\n");

  if (!isBlock) {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  }

  const lang = match?.[1] ?? "text";

  const handleCopy = () => {
    navigator.clipboard?.writeText(raw).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-border-hairline bg-surface-0">
      <div className="flex items-center justify-between border-b border-border-hairline px-3 py-1.5">
        <span className="font-mono text-[11px] font-medium text-fg-muted">{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Code copied" : "Copy code block"}
          className="inline-flex min-h-[24px] items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium text-fg-muted transition-colors hover:bg-surface-3 hover:text-fg"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" strokeWidth={1.75} aria-hidden="true" />
              <span className="text-success">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-fg">
        <code className={className} {...props}>
          {raw}
        </code>
      </pre>
    </div>
  );
}

interface ProseMarkdownProps {
  content: string;
  className?: string;
}

export const ProseMarkdown = memo(function ProseMarkdown({ content, className }: ProseMarkdownProps) {
  return (
    <div className={cn("lh-prose", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          pre: ({ children }) => <>{children}</>,
          code: CodeBlock,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});

export function InlineMathMarkdown({ content, className }: ProseMarkdownProps) {
  return (
    <div className={cn("lh-prose text-[0.94em] leading-[1.6]", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          p: ({ children }) => <p className="m-0">{children}</p>,
          pre: ({ children }) => <>{children}</>,
          code: CodeBlock,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
