"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { cn } from "cn"

import { CapabilityPanel } from "@/components/inspector/capability-panel"
import { ServerFields } from "@/components/inspector/server-fields"
import { Button } from "@/components/ui/button"
import { connectServer, disconnectServer } from "@/lib/mcp-api"
import { draftError, endpointLabel } from "@/lib/mcp-config"
import type { McpServer, McpServerDraft } from "@/types/mcp"

export function ServerDetail({
  server,
  servers,
  onChange,
}: {
  server: McpServer
  servers: McpServer[]
  onChange: (server: McpServer) => void
}) {
  const [settingsOpen, setSettingsOpen] = useState(!server.connected)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function changeDraft(draft: McpServerDraft) {
    setError(null)
    onChange({ ...server, ...draft, connected: server.connected })
  }

  async function toggleConnection() {
    if (pending) return
    if (server.connected) {
      setPending(true)
      try {
        await disconnectServer(server.id)
        setError(null)
        setSettingsOpen(true)
        onChange({ ...server, connected: false })
      } catch (err) {
        setError(err instanceof Error ? err.message : "연결 해제에 실패했습니다.")
      } finally {
        setPending(false)
      }
      return
    }

    const message = draftError(server, servers, server.id)
    if (message) {
      setError(message)
      setSettingsOpen(true)
      return
    }

    const next = {
      ...server,
      name: server.name.trim(),
      command: server.command.trim(),
      url: server.url.trim(),
    }
    setPending(true)
    try {
      await connectServer(next)
      setError(null)
      setSettingsOpen(false)
      onChange({ ...next, connected: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : "연결에 실패했습니다.")
      setSettingsOpen(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-[#f7f6f2]">
            {server.name || "이름 없음"}
          </h2>
          <p className="truncate text-xs text-[#f7f6f2]">
            {server.connected ? "연결됨" : "연결 안 됨"}
            {" · "}
            {server.transport === "stdio" ? "STDIO" : "Streamable HTTP"}
            {" · "}
            {endpointLabel(server)}
          </p>
        </div>
        <Button
          type="button"
          onClick={toggleConnection}
          disabled={pending}
          className="shrink-0 bg-[var(--purin-beret)] text-[#f7f6f2] hover:bg-[var(--purin-beret-deep)]"
        >
          {pending ? (server.connected ? "해제 중..." : "연결 중...") : server.connected ? "연결 해제" : "연결"}
        </Button>
      </div>

      {error ? <p className="px-4 text-sm text-[#ffc9d2]">{error}</p> : null}

      <div className="px-4 pb-2">
        <button
          type="button"
          onClick={() => setSettingsOpen((open) => !open)}
          aria-expanded={settingsOpen}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#f7f6f2]"
        >
          <ChevronDown className={cn("size-3.5 transition-transform", settingsOpen ? "rotate-0" : "-rotate-90")} />
          연결 설정
        </button>
        {settingsOpen ? (
          <div className="pt-2">
            <ServerFields value={server} onChange={changeDraft} />
          </div>
        ) : null}
      </div>

      <CapabilityPanel
        key={server.id}
        server={server}
        onLost={(message) => {
          setError(message)
          setSettingsOpen(true)
          onChange({ ...server, connected: false })
        }}
      />
    </section>
  )
}
