"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { cn } from "cn"

import { PromptForm, ResourceForm, ToolForm } from "@/components/inspector/capability-forms"
import { McpApiError, connectServer, listServer, type McpCatalog } from "@/lib/mcp-api"
import type { McpServer } from "@/types/mcp"

async function loadCatalog(server: McpServer) {
  try {
    return await listServer(server.id)
  } catch (error) {
    if (!(error instanceof McpApiError) || error.code !== "session_lost") throw error
    try {
      await connectServer(server)
      return await listServer(server.id)
    } catch (restoreError) {
      const message = restoreError instanceof Error ? restoreError.message : "다시 연결하지 못했습니다."
      throw new McpApiError(message, "session_lost")
    }
  }
}

type Tab = "tools" | "resources" | "prompts"

const tabs: { id: Tab; label: string }[] = [
  { id: "tools", label: "Tools" },
  { id: "resources", label: "Resources" },
  { id: "prompts", label: "Prompts" },
]

export function CapabilityPanel({
  server,
  onLost,
}: {
  server: McpServer
  onLost: (message: string) => void
}) {
  const [tab, setTab] = useState<Tab>("tools")
  const [selected, setSelected] = useState("")
  const [catalog, setCatalog] = useState<McpCatalog | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const onLostRef = useRef(onLost)
  const serverRef = useRef(server)

  useEffect(() => {
    onLostRef.current = onLost
    serverRef.current = server
  }, [onLost, server])

  useEffect(() => {
    if (!server.connected) return
    const current = serverRef.current
    if (current.id !== server.id) return
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const next = await loadCatalog(current)
        if (cancelled) return
        setCatalog(next)
        setSelected((currentId) => currentId || next.tools[0]?.name || "")
      } catch (err) {
        if (cancelled) return
        const message = err instanceof Error ? err.message : "목록을 가져오지 못했습니다."
        setCatalog(null)
        setError(message)
        if (err instanceof McpApiError && err.code === "session_lost") onLostRef.current(message)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [server.connected, server.id])

  function selectTab(next: Tab) {
    setTab(next)
    if (!catalog) return
    const first =
      next === "tools"
        ? catalog.tools[0]?.name
        : next === "resources"
          ? catalog.resources[0]?.uri
          : catalog.prompts[0]?.name
    setSelected(first ?? "")
  }

  const counts = {
    tools: catalog?.tools.length ?? 0,
    resources: catalog?.resources.length ?? 0,
    prompts: catalog?.prompts.length ?? 0,
  }
  const tabError = catalog?.errors[tab]

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label="MCP 기능" className="flex gap-1 px-3 pt-1">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => selectTab(item.id)}
            className={cn(
              "rounded-xl px-3 py-1.5 text-sm font-semibold text-[#f7f6f2]",
              tab === item.id ? "bg-[var(--purin-beret)]" : "hover:bg-[var(--purin-butter)]"
            )}
          >
            {item.label}
            {server.connected && catalog ? <span className="ml-1 text-xs">{counts[item.id]}</span> : null}
          </button>
        ))}
      </div>

      {server.connected ? (
        <div role="tabpanel" className="flex min-h-0 flex-1 flex-col">
          {loading ? <p className="px-4 py-6 text-sm text-[#f7f6f2]">목록을 불러오는 중...</p> : null}
          {error ? (
            <div className="px-4 py-4">
              <p className="text-sm text-[#ffc9d2]">{error}</p>
            </div>
          ) : null}
          {tabError ? <p className="px-4 pt-3 text-sm text-[#ffc9d2]">{tabError}</p> : null}
          {catalog && tab === "tools" ? (
            <CatalogView
              items={catalog.tools.map((tool) => ({
                id: tool.name,
                label: tool.name,
                detail: tool.description,
              }))}
              selected={selected}
              onSelect={setSelected}
              empty="도구가 없습니다."
            >
              <ToolForm
                key={selected}
                serverId={server.id}
                tool={catalog.tools.find((tool) => tool.name === selected) ?? null}
                onLost={onLost}
              />
            </CatalogView>
          ) : null}
          {catalog && tab === "resources" ? (
            <CatalogView
              items={catalog.resources.map((resource) => ({
                id: resource.uri,
                label: resource.name,
                detail: resource.uri,
              }))}
              selected={selected}
              onSelect={setSelected}
              empty="리소스가 없습니다."
            >
              <ResourceForm
                key={selected}
                serverId={server.id}
                resource={catalog.resources.find((resource) => resource.uri === selected) ?? null}
                onLost={onLost}
              />
            </CatalogView>
          ) : null}
          {catalog && tab === "prompts" ? (
            <CatalogView
              items={catalog.prompts.map((prompt) => ({
                id: prompt.name,
                label: prompt.name,
                detail: prompt.description,
              }))}
              selected={selected}
              onSelect={setSelected}
              empty="프롬프트가 없습니다."
            >
              <PromptForm
                key={selected}
                serverId={server.id}
                prompt={catalog.prompts.find((prompt) => prompt.name === selected) ?? null}
                onLost={onLost}
              />
            </CatalogView>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center p-6">
          <div className="purin-empty w-full max-w-md rounded-2xl px-4 py-8 text-center">
            <p className="text-sm font-semibold text-[#f7f6f2]">연결하면 목록이 나타납니다</p>
            <p className="mt-1 text-sm text-[#f7f6f2]">
              Tools, Resources, Prompts를 고르고 이 화면에서 시험할 수 있어요.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

function CatalogView({
  items,
  selected,
  onSelect,
  empty,
  children,
}: {
  items: { id: string; label: string; detail: string }[]
  selected: string
  onSelect: (id: string) => void
  empty: string
  children: ReactNode
}) {
  if (items.length === 0) return <p className="px-4 py-6 text-sm text-[#f7f6f2]">{empty}</p>

  return (
    <div className="grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[14rem_minmax(0,1fr)] lg:grid-rows-1">
      <div className="max-h-40 overflow-y-auto border-b border-[color-mix(in_srgb,var(--purin-caramel)_45%,#16382d)] px-2 py-2 lg:max-h-none lg:border-r lg:border-b-0">
        <div className="flex flex-col gap-1">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={cn(
                "rounded-xl px-2.5 py-2 text-left",
                selected === item.id ? "bg-[var(--purin-butter)]" : "hover:bg-[#102820]"
              )}
            >
              <span className="block truncate text-sm font-medium text-[#f7f6f2]">{item.label}</span>
              <span className="block truncate text-[11px] text-[#f7f6f2]/70">{item.detail}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-0 overflow-y-auto">{children}</div>
    </div>
  )
}
