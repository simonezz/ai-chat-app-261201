import { authHeader } from "@/lib/supabase/session"
import type { McpPrompt, McpResource, McpServer, McpTool } from "@/types/mcp"

export type McpCatalog = {
  tools: McpTool[]
  resources: McpResource[]
  prompts: McpPrompt[]
  errors: {
    tools?: string
    resources?: string
    prompts?: string
  }
}

export class McpApiError extends Error {
  code?: string

  constructor(message: string, code?: string) {
    super(message)
    this.code = code
  }
}

export function connectServer(server: McpServer) {
  return mcpRequest({ action: "connect", server })
}

export function disconnectServer(serverId: string) {
  return mcpRequest({ action: "disconnect", serverId })
}

export function listServer(serverId: string) {
  return mcpRequest<McpCatalog>({ action: "list", serverId })
}

export function callServerTool(serverId: string, name: string, args: Record<string, unknown>) {
  return mcpRequest<{ result: unknown }>({ action: "callTool", serverId, name, arguments: args }).then(
    (payload) => payload.result
  )
}

export function readServerResource(serverId: string, uri: string) {
  return mcpRequest<{ result: unknown }>({ action: "readResource", serverId, uri }).then(
    (payload) => payload.result
  )
}

export function getServerPrompt(serverId: string, name: string, args: Record<string, string>) {
  return mcpRequest<{ result: unknown }>({ action: "getPrompt", serverId, name, arguments: args }).then(
    (payload) => payload.result
  )
}

async function mcpRequest<T>(body: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch("/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify(body),
    })
  } catch (error) {
    if (error instanceof Error && error.message === "로그인이 필요합니다.") {
      throw new McpApiError(error.message)
    }
    throw new McpApiError("MCP 서버에 요청하지 못했습니다.")
  }

  const payload = (await response.json().catch(() => null)) as { error?: unknown; code?: unknown } | null
  if (!response.ok) {
    const message = payload && typeof payload.error === "string" ? payload.error : "MCP 요청에 실패했습니다."
    const code = payload && typeof payload.code === "string" ? payload.code : undefined
    throw new McpApiError(message, code)
  }
  return payload as T
}
