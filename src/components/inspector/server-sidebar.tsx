"use client"

import { useState, type FormEvent } from "react"
import { Plus, Trash2 } from "lucide-react"
import { cn } from "cn"

import { ServerFields } from "@/components/inspector/server-fields"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { draftError, emptyServerDraft, endpointLabel } from "@/lib/mcp-config"
import type { McpServer, McpServerDraft } from "@/types/mcp"

export function ServerSidebar({
  servers,
  selectedId,
  onSelect,
  onAdd,
  onRemove,
}: {
  servers: McpServer[]
  selectedId: string | null
  onSelect: (id: string) => void
  onAdd: (draft: McpServerDraft) => void
  onRemove: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<McpServerDraft>(emptyServerDraft)
  const [error, setError] = useState<string | null>(null)
  const [pendingId, setPendingId] = useState<string | null>(null)

  function changeDraft(next: McpServerDraft) {
    setError(null)
    setDraft(next)
  }

  function addServer(event: FormEvent) {
    event.preventDefault()
    const message = draftError(draft, servers)
    if (message) {
      setError(message)
      return
    }
    onAdd({
      ...draft,
      name: draft.name.trim(),
      command: draft.command.trim(),
      url: draft.url.trim(),
    })
    setDraft(emptyServerDraft)
    setError(null)
    setOpen(false)
  }

  return (
    <aside
      className={cn(
        "flex min-h-0 w-full shrink-0 flex-col overflow-hidden border-b border-[color-mix(in_srgb,var(--purin-caramel)_65%,#102820)] bg-[#102820] md:h-full md:max-h-none md:w-80 md:border-r md:border-b-0",
        open ? "max-h-[78%]" : "max-h-[46%] min-h-52"
      )}
    >
      <div className="flex items-center justify-between px-3 py-3">
        <p className="text-sm font-semibold text-[#f7f6f2]">MCP 서버</p>
        <Button
          type="button"
          size="sm"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="bg-[var(--purin-beret)] text-[#f7f6f2] hover:bg-[var(--purin-beret-deep)]"
        >
          <Plus />
          서버 추가
        </Button>
      </div>
      <Separator className="bg-[color-mix(in_srgb,var(--purin-caramel)_55%,white)]" />

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {servers.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-[#f7f6f2]">아직 서버가 없습니다.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {servers.map((server) => {
              const active = server.id === selectedId
              const pending = pendingId === server.id
              return (
                <div
                  key={server.id}
                  className={cn(
                    "flex items-center gap-1 rounded-xl px-2 py-2",
                    active ? "bg-[var(--purin-beret)] text-[#f7f6f2]" : "hover:bg-[var(--purin-butter)]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(server.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          server.connected ? "bg-[#145239]" : "bg-[var(--purin-caramel)]"
                        )}
                        aria-hidden
                      />
                      <span className="truncate text-sm font-medium text-[#f7f6f2]">
                        {server.name || "이름 없음"}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#102820] px-1.5 py-0.5 text-[10px] font-semibold text-[#f7f6f2]">
                        {server.transport === "stdio" ? "STDIO" : "HTTP"}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate pl-4 text-[11px] text-[#f7f6f2]/75">
                      {endpointLabel(server)}
                    </span>
                  </button>
                  {pending ? (
                    <span className="flex shrink-0 flex-col gap-1">
                      <button
                        type="button"
                        className="text-[11px] font-semibold text-[#f7f6f2]"
                        onClick={() => {
                          onRemove(server.id)
                          setPendingId(null)
                        }}
                      >
                        삭제
                      </button>
                      <button
                        type="button"
                        className="text-[11px] text-[#f7f6f2]/70"
                        onClick={() => setPendingId(null)}
                      >
                        취소
                      </button>
                    </span>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${server.name} 삭제`}
                      onClick={() => setPendingId(server.id)}
                      className="shrink-0 text-[#f7f6f2] hover:bg-[#16382d] hover:text-[#f7f6f2]"
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {open ? (
        <form
          onSubmit={addServer}
          className="flex max-h-[70%] shrink-0 flex-col border-t border-[color-mix(in_srgb,var(--purin-caramel)_55%,#102820)] px-3 py-3"
        >
          <div className="min-h-0 overflow-y-auto">
            <ServerFields value={draft} onChange={changeDraft} />
            {error ? <p className="mt-2 text-sm text-[#ffc9d2]">{error}</p> : null}
          </div>
          <Button
            type="submit"
            className="mt-3 w-full shrink-0 bg-[var(--purin-beret)] text-[#f7f6f2] hover:bg-[var(--purin-beret-deep)]"
          >
            추가
          </Button>
        </form>
      ) : null}
    </aside>
  )
}
