"use client"

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react"
import Link from "next/link"
import { ArrowLeft, Download, Upload } from "lucide-react"
import { cn } from "cn"

import { ServerDetail } from "@/components/inspector/server-detail"
import { ServerSidebar } from "@/components/inspector/server-sidebar"
import { Button, buttonVariants } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useInspectorStore } from "@/hooks/use-inspector-store"
import { disconnectServer } from "@/lib/mcp-api"
import { draftError, serversFromJsonText, serversToJson } from "@/lib/mcp-config"
import type { McpServer, McpServerDraft } from "@/types/mcp"

export function Inspector() {
  const { servers, selectedId, commit, ready, error, retry } = useInspectorStore()
  const [importOpen, setImportOpen] = useState(false)
  const [importText, setImportText] = useState("")
  const [importError, setImportError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const importTitleId = useId()
  const selected = servers.find((server) => server.id === selectedId) ?? null

  useEffect(() => {
    if (!importOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setImportOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [importOpen])

  function addServer(draft: McpServerDraft) {
    const server: McpServer = { ...draft, id: crypto.randomUUID(), connected: false }
    commit({ servers: [...servers, server], selectedId: server.id })
    setNotice(null)
  }

  function updateServer(next: McpServer) {
    commit({
      servers: servers.map((server) => (server.id === next.id ? next : server)),
      selectedId,
    })
  }

  function removeServer(id: string) {
    if (servers.some((server) => server.id === id && server.connected)) void disconnectServer(id)
    const remaining = servers.filter((server) => server.id !== id)
    commit({
      servers: remaining,
      selectedId: selectedId === id ? (remaining[0]?.id ?? null) : selectedId,
    })
  }

  function exportConfig() {
    for (const server of servers) {
      const message = draftError(server, servers, server.id)
      if (message) {
        setNotice(message)
        return
      }
    }

    const blob = new Blob([JSON.stringify(serversToJson(servers), null, 2)], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = "mcp.json"
    anchor.click()
    URL.revokeObjectURL(url)
    setNotice(null)
  }

  function applyImport() {
    if (!importText.trim()) {
      setImportError("JSON을 붙여 넣으세요.")
      return
    }
    try {
      const next = serversFromJsonText(importText)
      for (const server of servers) {
        if (server.connected) void disconnectServer(server.id)
      }
      commit({ servers: next, selectedId: next[0]?.id ?? null })
      setImportText("")
      setImportError(null)
      setImportOpen(false)
      setNotice(null)
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "가져오기에 실패했습니다.")
    }
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setImportText(await file.text())
    setImportError(null)
  }

  if (!ready) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 px-6 text-center text-sm text-[#f7f6f2]">
        {error ? (
          <>
            <p>{error}</p>
            {error.startsWith("익명") ? (
              <a
                href="https://supabase.com/dashboard/project/mtexmpqkujniqdoaxsnh/auth/providers"
                className="underline"
                target="_blank"
                rel="noreferrer"
              >
                Anonymous Sign-Ins 설정
              </a>
            ) : null}
            <Button type="button" onClick={retry}>
              다시 시도
            </Button>
          </>
        ) : (
          "인스펙터 불러오는 중..."
        )}
      </div>
    )
  }

  return (
    <div className="mx-auto flex h-dvh w-full max-w-6xl flex-col px-2 py-2 text-[#f7f6f2] sm:px-4 sm:py-3">
      <div className="purin-shell relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem]">
        <header className="purin-header flex items-center justify-between gap-3 px-3 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href="/"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "text-[#f7f6f2] hover:bg-white/15 hover:text-[#f7f6f2]"
              )}
            >
              <ArrowLeft />
              <span className="hidden sm:inline">채팅</span>
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-[#f7f6f2]">MCP 인스펙터</h1>
              <p className="truncate text-xs text-[#f7f6f2]">STDIO와 Streamable HTTP 서버를 검사합니다</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setImportError(null)
                setImportOpen(true)
              }}
              className="text-[#f7f6f2] hover:bg-white/15 hover:text-[#f7f6f2]"
            >
              <Upload />
              <span className="hidden sm:inline">가져오기</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={exportConfig}
              className="text-[#f7f6f2] hover:bg-white/15 hover:text-[#f7f6f2]"
            >
              <Download />
              <span className="hidden sm:inline">내보내기</span>
            </Button>
          </div>
        </header>

        {error ? (
          <div className="flex items-center justify-between gap-2 px-4 py-2 text-sm text-[#ffc9d2]">
            <p>{error}</p>
            <Button type="button" variant="outline" size="sm" onClick={retry}>
              다시 시도
            </Button>
          </div>
        ) : null}

        {notice ? (
          <p role="status" className="px-4 py-2 text-sm text-[#ffc9d2]">
            {notice}
          </p>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <ServerSidebar
            servers={servers}
            selectedId={selected?.id ?? null}
            onSelect={(id) => commit({ servers, selectedId: id })}
            onAdd={addServer}
            onRemove={removeServer}
          />
          {selected ? (
            <ServerDetail
              key={selected.id}
              server={selected}
              servers={servers}
              onChange={updateServer}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center p-6">
              <div className="purin-empty w-full max-w-md rounded-2xl px-4 py-10 text-center">
                <p className="text-sm font-semibold text-[#f7f6f2]">서버를 선택하세요</p>
                <p className="mt-1 text-sm text-[#f7f6f2]">왼쪽에서 추가하거나 JSON을 가져올 수 있어요.</p>
              </div>
            </div>
          )}
        </div>

        {importOpen ? (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-[rgb(14_42_34_/_55%)] p-4"
            onMouseDown={() => setImportOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={importTitleId}
              className="purin-shell w-full max-w-lg rounded-2xl p-4"
              onMouseDown={(event) => event.stopPropagation()}
            >
              <h2 id={importTitleId} className="text-base font-semibold text-[#f7f6f2]">
                설정 가져오기
              </h2>
              <p className="mt-1 text-xs text-[#f7f6f2]">
                mcpServers JSON으로 현재 목록을 바꿉니다. 연결 상태는 포함되지 않습니다.
              </p>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={onFile}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-3 text-[#f7f6f2] hover:bg-white/15 hover:text-[#f7f6f2]"
                onClick={() => fileRef.current?.click()}
              >
                JSON 파일 선택
              </Button>
              <Textarea
                value={importText}
                onChange={(event) => {
                  setImportText(event.target.value)
                  setImportError(null)
                }}
                placeholder={'{\n  "mcpServers": {\n    "filesystem": { "command": "npx", "args": ["-y", "server"] }\n  }\n}'}
                className="mt-2 min-h-48 bg-[#102820] font-mono text-xs text-[#f7f6f2] placeholder:text-[#f7f6f2]/80"
              />
              {importError ? <p className="mt-2 text-sm text-[#ffc9d2]">{importError}</p> : null}
              <div className="mt-3 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setImportOpen(false)}
                  className="text-[#f7f6f2] hover:bg-white/15 hover:text-[#f7f6f2]"
                >
                  닫기
                </Button>
                <Button
                  type="button"
                  onClick={applyImport}
                  className="bg-[var(--purin-beret)] text-[#f7f6f2] hover:bg-[var(--purin-beret-deep)]"
                >
                  적용
                </Button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  )
}
