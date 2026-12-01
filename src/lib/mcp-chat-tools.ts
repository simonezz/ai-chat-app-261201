import type { FunctionDeclaration } from "@google/genai"

import { McpFailure, callTool, connectSession, ensureSession, listServerTools } from "@/lib/mcp-session"
import type { McpServer } from "@/types/mcp"

const RESULT_LIMIT = 6000

export type ToolBinding = {
  alias: string
  serverId: string
  serverName: string
  toolName: string
}

export async function loadToolBindings(servers: McpServer[]) {
  const bindings: ToolBinding[] = []
  const declarations: FunctionDeclaration[] = []

  for (const server of servers) {
    const tools = await toolsFor(server)
    if (!tools) continue

    for (const tool of tools) {
      const alias = functionAlias(bindings.length, tool.name)
      const serverName = server.name.trim() || server.id
      bindings.push({ alias, serverId: server.id, serverName, toolName: tool.name })
      declarations.push({
        name: alias,
        description: `[${serverName}] ${tool.description}`.slice(0, 1024),
        parametersJsonSchema: cleanSchema(tool.inputSchema),
      })
    }
  }

  return { bindings: bindings.slice(0, 512), declarations: declarations.slice(0, 512) }
}

export async function runBoundTool(bindings: ToolBinding[], alias: string, args: Record<string, unknown>) {
  const binding = bindings.find((item) => item.alias === alias)
  if (!binding) return { ok: false as const, text: "알 수 없는 도구입니다.", images: [] }

  try {
    return summarizeToolResult(await callTool(binding.serverId, binding.toolName, args))
  } catch (error) {
    return {
      ok: false as const,
      text: error instanceof Error ? error.message : "도구 실행에 실패했습니다.",
      images: [],
    }
  }
}

async function toolsFor(server: McpServer) {
  try {
    await ensureSession(server)
    return await listServerTools(server.id)
  } catch (error) {
    if (!(error instanceof McpFailure) || error.code !== "session_lost") return null
  }

  try {
    await connectSession(server)
    return await listServerTools(server.id)
  } catch {
    return null
  }
}

function functionAlias(index: number, toolName: string) {
  const safe = toolName.replace(/[^a-zA-Z0-9_.:-]/g, "_").replace(/^[^a-zA-Z_]+/, "")
  return `m${index}_${safe || "tool"}`.slice(0, 128)
}

function cleanSchema(schema: Record<string, unknown>) {
  const next = { ...schema }
  delete next.$schema
  return Object.keys(next).length ? next : { type: "object", properties: {} }
}

function summarizeToolResult(result: unknown) {
  const record = result && typeof result === "object" ? (result as Record<string, unknown>) : null
  const failed = Boolean(record?.isError)
  const content = Array.isArray(record?.content) ? record.content : []
  const text = content
    .map((item) => {
      if (!item || typeof item !== "object") return ""
      const part = item as { type?: string; text?: string }
      return part.type === "text" && part.text ? part.text : ""
    })
    .filter(Boolean)
    .join("\n")
  const images = content.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const part = item as { type?: string; data?: string; mimeType?: string }
    if (part.type !== "image" || !part.data) return []
    const mimeType = part.mimeType || "image/png"
    const dataUrl = part.data.startsWith("data:") ? part.data : `data:${mimeType};base64,${part.data}`
    return [{ mimeType, dataUrl }]
  })

  const summary = text || (images.length ? "이미지가 생성되었습니다." : JSON.stringify(result, null, 2))
  return { ok: !failed, text: limitText(summary), images }
}

function limitText(text: string) {
  if (text.length <= RESULT_LIMIT) return text
  return `${text.slice(0, RESULT_LIMIT)}\n…(결과가 길어 일부만 표시합니다)`
}
