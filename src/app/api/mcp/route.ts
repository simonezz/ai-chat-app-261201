import {
  McpFailure,
  callTool,
  connectSession,
  disconnectSession,
  getPrompt,
  listCatalog,
  readResource,
} from "@/lib/mcp-session"
import type { McpServer, McpTransport } from "@/types/mcp"
import { requireRequestUser } from "@/lib/supabase/request-user"

export async function POST(request: Request) {
  const user = await requireRequestUser(request)
  if (!user) return errorResponse("로그인이 필요합니다.", 401)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse("잘못된 요청입니다.", 400)
  }

  if (!body || typeof body !== "object") return errorResponse("잘못된 요청입니다.", 400)

  try {
    const result = await dispatch(body as Record<string, unknown>)
    return Response.json(result)
  } catch (error) {
    if (error instanceof McpFailure) return errorResponse(error.message, error.status, error.code)
    return errorResponse("MCP 요청에 실패했습니다.", 500)
  }
}

async function dispatch(body: Record<string, unknown>) {
  const serverId = typeof body.serverId === "string" ? body.serverId : ""

  switch (body.action) {
    case "connect":
      await connectSession(readServer(body.server))
      return { ok: true }
    case "disconnect":
      if (!serverId) throw new McpFailure("서버 id가 필요합니다.")
      await disconnectSession(serverId)
      return { ok: true }
    case "list":
      if (!serverId) throw new McpFailure("서버 id가 필요합니다.")
      return listCatalog(serverId)
    case "callTool":
      if (!serverId || typeof body.name !== "string") throw new McpFailure("도구 이름이 필요합니다.")
      return { result: await callTool(serverId, body.name, readRecord(body.arguments)) }
    case "readResource":
      if (!serverId || typeof body.uri !== "string") throw new McpFailure("리소스 URI가 필요합니다.")
      return { result: await readResource(serverId, body.uri) }
    case "getPrompt":
      if (!serverId || typeof body.name !== "string") throw new McpFailure("프롬프트 이름이 필요합니다.")
      return { result: await getPrompt(serverId, body.name, readStringRecord(body.arguments)) }
    default:
      throw new McpFailure("지원하지 않는 요청입니다.")
  }
}

function readServer(value: unknown): McpServer {
  if (!value || typeof value !== "object") throw new McpFailure("서버 설정이 필요합니다.")
  const server = value as Record<string, unknown>
  const transport = server.transport
  if (transport !== "stdio" && transport !== "http") {
    throw new McpFailure("STDIO 또는 Streamable HTTP만 연결할 수 있습니다.")
  }
  return {
    id: readString(server.id, "서버 id"),
    name: readString(server.name, "서버 이름"),
    transport: transport as McpTransport,
    command: readString(server.command, "명령", true),
    argsText: readString(server.argsText, "인자", true),
    envText: readString(server.envText, "환경 변수", true),
    url: readString(server.url, "URL", true),
    headersText: readString(server.headersText, "헤더", true),
    connected: false,
  }
}

function readString(value: unknown, label: string, optional = false) {
  if (typeof value !== "string" || (!optional && !value.trim())) {
    throw new McpFailure(`${label} 값이 올바르지 않습니다.`)
  }
  return value
}

function readRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new McpFailure("인자는 객체여야 합니다.")
  }
  return value as Record<string, unknown>
}

function readStringRecord(value: unknown) {
  const record = readRecord(value ?? {})
  for (const item of Object.values(record)) {
    if (typeof item !== "string") throw new McpFailure("프롬프트 인자는 문자열이어야 합니다.")
  }
  return record as Record<string, string>
}

function errorResponse(message: string, status: number, code?: string) {
  return Response.json(code ? { error: message, code } : { error: message }, { status })
}
