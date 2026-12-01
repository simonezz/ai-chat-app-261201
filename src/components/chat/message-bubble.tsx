import { LoaderCircle } from "lucide-react"

import { MarkdownMessage } from "@/components/chat/markdown-message"
import { ToolCard } from "@/components/chat/tool-card"
import type { ChatMessage } from "@/types/chat"
import { cn } from "cn"

export function MessageBubble({
  message,
  pending,
}: {
  message: ChatMessage
  pending: boolean
}) {
  const runningTool = message.toolCalls?.some((call) => call.status === "running")

  return (
    <div className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-[1.35rem] px-3.5 py-2.5",
          message.role === "user"
            ? "purin-user-bubble rounded-br-md"
            : "purin-assistant-bubble rounded-bl-md"
        )}
      >
        {message.attachments?.length ? (
          <div className="mb-2 flex flex-wrap gap-2">
            {message.attachments.map((file) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={file.id}
                src={file.dataUrl}
                alt={file.name}
                className="h-24 w-24 rounded-xl object-cover"
              />
            ))}
          </div>
        ) : null}

        {message.toolCalls?.length ? (
          <div className="mb-2 flex flex-col gap-2">
            {message.toolCalls.map((call) => (
              <ToolCard key={call.id} call={call} />
            ))}
          </div>
        ) : null}

        {message.role === "assistant" ? (
          message.content ? (
            <MarkdownMessage content={message.content} />
          ) : pending ? (
            <span className="inline-flex items-center gap-2 text-[var(--arcade-ink)]">
              <LoaderCircle className="size-3.5 animate-spin" />
              {runningTool ? "도구를 실행하는 중..." : "콩순이가 생각 중..."}
            </span>
          ) : null
        ) : message.content ? (
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
        ) : null}
      </div>
    </div>
  )
}
