"use client"

import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"

import { cn } from "cn"

type MarkdownMessageProps = {
  content: string
  className?: string
}

export function MarkdownMessage({ content, className }: MarkdownMessageProps) {
  return (
    <div className={cn("markdown-body text-sm leading-relaxed", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
          ul: ({ children }) => (
            <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-inherit">{children}</strong>
          ),
          em: ({ children }) => <em className="italic">{children}</em>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-inherit underline underline-offset-2"
            >
              {children}
            </a>
          ),
          h1: ({ children }) => (
            <h1 className="mb-2 text-base font-bold text-inherit">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 text-sm font-bold text-inherit">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-1.5 text-sm font-semibold text-inherit">
              {children}
            </h3>
          ),
          blockquote: ({ children }) => (
            <blockquote className="mb-2 border-l-[3px] border-[var(--purin-caramel)] pl-3 text-inherit italic last:mb-0">
              {children}
            </blockquote>
          ),
          code: ({ className: codeClassName, children }) => {
            const isBlock = Boolean(codeClassName)
            if (isBlock) {
              return <code className={codeClassName}>{children}</code>
            }
            return (
              <code className="rounded-md border border-[var(--arcade-line)] bg-[#e7f6ff] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--arcade-ink)]">
                {children}
              </code>
            )
          },
          pre: ({ children }) => (
            <pre className="mb-2 overflow-x-auto rounded-xl border-[3px] border-[var(--arcade-line)] bg-[#e7f6ff] px-3 py-2.5 font-mono text-[0.8em] leading-relaxed text-[var(--arcade-ink)] last:mb-0">
              {children}
            </pre>
          ),
          table: ({ children }) => (
            <div className="mb-2 overflow-x-auto last:mb-0">
              <table className="w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border border-[var(--purin-caramel)] bg-[var(--purin-custard)] px-2 py-1.5 font-semibold">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border border-[var(--purin-caramel)] px-2 py-1.5">
              {children}
            </td>
          ),
          hr: () => <hr className="my-3 border-[var(--purin-caramel)]" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}
