import { memo, useEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";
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
  const timerRef = useRef<number | null>(null);
  const raw = String(children ?? "").replace(/\n$/, "");
  const match = /language-([^\s]+)/.exec(className || "");
  const isBlock = Boolean(match) || raw.includes("\n");

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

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
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-border-hairline bg-surface-0">
      <div className="flex items-center justify-between border-b border-border-hairline bg-surface-2/60 px-3.5 py-2">
        <span className="rounded-md border border-border-hairline bg-surface-1/80 px-2 py-0.5 font-mono text-[11px] font-medium text-fg-muted">
          {lang}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Code copied" : "Copy code block"}
          className={cn(
            "inline-flex min-h-[26px] items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11.5px] font-medium transition-colors",
            copied
              ? "border-success/35 bg-success/10 text-success"
              : "border-transparent text-fg-muted hover:border-border-hairline hover:bg-surface-3 hover:text-fg"
          )}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-success" strokeWidth={1.75} aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-[13px] leading-relaxed text-fg">
        <code className={className} {...props}>
          {raw}
        </code>
      </pre>
    </div>
  );
}

export interface ProseMarkdownProps {
  content: string;
  className?: string;
}

export const ProseMarkdown = memo(function ProseMarkdown({
  content,
  className,
}: Readonly<ProseMarkdownProps>) {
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

export function InlineMathMarkdown({ content, className }: Readonly<ProseMarkdownProps>) {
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
