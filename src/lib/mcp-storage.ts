import type { McpServer } from "@/types/mcp"

export const INSPECTOR_STORAGE_KEY = "mcp-inspector"

export type InspectorStore = {
  servers: McpServer[]
  selectedId: string | null
}

export function readLocalInspector(): InspectorStore | null {
  if (typeof window === "undefined") return null
  const raw = localStorage.getItem(INSPECTOR_STORAGE_KEY)
  if (!raw) return null
  return parseInspectorStore(raw)
}

export function clearLocalInspector() {
  if (typeof window === "undefined") return
  localStorage.removeItem(INSPECTOR_STORAGE_KEY)
}

export function parseInspectorStore(raw: string): InspectorStore | null {
  try {
    const value = JSON.parse(raw) as unknown
    if (!value || typeof value !== "object") return null
    const servers = (value as { servers?: unknown }).servers
    if (!Array.isArray(servers) || !servers.every(isServer)) return null
    const selected = (value as { selectedId?: unknown }).selectedId
    const selectedId = typeof selected === "string" ? selected : null
    return {
      servers,
      selectedId: servers.some((server) => server.id === selectedId)
        ? selectedId
        : (servers[0]?.id ?? null),
    }
  } catch {
    return null
  }
}

function isServer(value: unknown): value is McpServer {
  if (!value || typeof value !== "object") return false
  const server = value as Record<string, unknown>
  return (
    typeof server.id === "string" &&
    typeof server.name === "string" &&
    (server.transport === "stdio" || server.transport === "http") &&
    typeof server.command === "string" &&
    typeof server.argsText === "string" &&
    typeof server.envText === "string" &&
    typeof server.url === "string" &&
    typeof server.headersText === "string" &&
    typeof server.connected === "boolean"
  )
}
