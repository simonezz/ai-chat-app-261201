"use client"

import { MessageSquarePlus, PanelLeftClose, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import type { ChatSession } from "@/types/chat"
import { cn } from "cn"

type SessionSidebarProps = {
  sessions: ChatSession[]
  activeSessionId?: string
  onSelect: (sessionId: string) => void
  onCreate: () => void
  onDelete: (sessionId: string) => void
  onClose?: () => void
  disabled?: boolean
}

export function SessionSidebar({
  sessions,
  activeSessionId,
  onSelect,
  onCreate,
  onDelete,
  onClose,
  disabled,
}: SessionSidebarProps) {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r-4 border-[var(--arcade-line)] bg-[#e7f6ff]">
      <div className="flex items-center gap-2 px-3 py-3">
        <Button
          type="button"
          className="min-w-0 flex-1 justify-start gap-2 rounded-xl border-[3px] border-[var(--arcade-line)] bg-[var(--arcade-yellow)] text-[var(--arcade-ink)] shadow-[0_3px_0_#16407a] hover:bg-[var(--purin-beret-deep)]"
          onClick={onCreate}
          disabled={disabled}
        >
          <MessageSquarePlus />
          새 대화
        </Button>
        {onClose ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="대화 목록 닫기"
            className="shrink-0 text-[var(--purin-beret)] hover:bg-[var(--purin-butter)]"
          >
            <PanelLeftClose />
          </Button>
        ) : null}
      </div>

      <Separator className="bg-[var(--arcade-line)]" />

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        <p className="px-2 pb-2 text-[11px] font-medium tracking-wide text-[var(--arcade-ink)] uppercase">
          이전 대화
        </p>
        <div className="flex flex-col gap-1">
          {sessions.map((session) => {
            const active = session.id === activeSessionId
            return (
              <div
                key={session.id}
                className={cn(
                  "group flex items-center gap-1 rounded-xl px-2 py-2 transition-colors",
                  active
                    ? "border-[3px] border-[var(--arcade-line)] bg-[var(--arcade-yellow)] text-[var(--arcade-ink)]"
                    : "hover:bg-white text-[var(--arcade-ink)]"
                )}
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => onSelect(session.id)}
                  disabled={disabled}
                >
                  <p className="truncate text-sm font-medium">{session.title}</p>
                  <p className="truncate text-[11px] text-[var(--arcade-ink)]">
                    {formatUpdatedAt(session.updatedAt)} · 메시지 {session.messages.length}
                  </p>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="opacity-70 hover:bg-white/70 hover:opacity-100"
                  onClick={() => onDelete(session.id)}
                  disabled={disabled}
                  aria-label={`${session.title} 삭제`}
                >
                  <Trash2 />
                </Button>
              </div>
            )
          })}
        </div>
      </div>
    </aside>
  )
}

function formatUpdatedAt(timestamp: number) {
  if (!timestamp) return "방금"
  return new Intl.DateTimeFormat("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp)
}
