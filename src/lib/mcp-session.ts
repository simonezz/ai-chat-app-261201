import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client"
import { StdioClientTransport, getDefaultEnvironment } from "@modelcontextprotocol/client/stdio"

import { readTransport } from "@/lib/mcp-config"
import type { McpPrompt, McpResource, McpServer, McpTool } from "@/types/mcp"

type Session = {
  client: Client
  signature: string
}

type Catalog = {
  tools: McpTool[]
  resources: McpResource[]
  prompts: McpPrompt[]
  errors: {
    tools?: string
    resources?: string
    prompts?: string
  }
}

export class McpFailure extends Error {
  status: number
  code?: string

  constructor(message: string, status = 400, code?: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const globalStore = globalThis as typeof globalThis & {
  __mcpSessions?: Map<string, Session>
}

function sessions() {
  globalStore.__mcpSessions ??= new Map()
  return globalStore.__mcpSessions
}

function readConfig(server: McpServer) {
  try {
    return readTransport(server)
  } catch (error) {
    throw new McpFailure(error instanceof Error ? error.message : "설정을 확인하세요.")
  }
}

function forget(serverId: string, session: Session) {
  if (sessions().get(serverId) === session) sessions().delete(serverId)
}

function requireSession(serverId: string) {
  const session = sessions().get(serverId)
  if (!session) {
    throw new McpFailure("연결이 끊어졌습니다. 다시 연결하세요.", 409, "session_lost")
  }
  return session
}

export async function connectSession(server: McpServer) {
  if (!server.id.trim()) throw new McpFailure("서버 id가 필요합니다.")
  const config = readConfig(server)
  await disconnectSession(server.id)

  const client = new Client({ name: "ai-chat-app", version: "0.1.0" })
  const transport =
    config.transport === "http"
      ? new StreamableHTTPClientTransport(new URL(config.url), {
          requestInit: { headers: config.headers },
        })
      : new StdioClientTransport({
          command: config.command,
          args: config.args,
          env: Object.keys(config.env).length
            ? { ...getDefaultEnvironment(), ...config.env }
            : undefined,
        })

  const session: Session = { client, signature: sessionSignature(server) }
  try {
    await client.connect(transport)
  } catch (error) {
    await client.close().catch(() => {})
    throw failureFrom(error)
  }

  const previousClose = transport.onclose
  transport.onclose = () => {
    forget(server.id, session)
    previousClose?.()
  }
  sessions().set(server.id, session)
}

export async function ensureSession(server: McpServer) {
  const current = sessions().get(server.id)
  if (current?.signature === sessionSignature(server)) return
  await connectSession(server)
}

function sessionSignature(server: McpServer) {
  const config = readTransport(server)
  return config.transport === "http"
    ? JSON.stringify(["http", config.url, config.headers])
    : JSON.stringify(["stdio", config.command, config.args, config.env])
}

export async function disconnectSession(serverId: string) {
  const session = sessions().get(serverId)
  if (!session) return
  sessions().delete(serverId)
  await session.client.close().catch(() => {})
}

export async function listServerTools(serverId: string) {
  const session = requireSession(serverId)
  try {
    return (await session.client.listTools()).tools.map(toTool)
  } catch (error) {
    throw failureFrom(error, session, serverId)
  }
}

export async function listCatalog(serverId: string): Promise<Catalog> {
  const session = requireSession(serverId)
  const [tools, resources, prompts] = await Promise.all([
    readList(session, serverId, "도구", async () => (await session.client.listTools()).tools.map(toTool)),
    readList(session, serverId, "리소스", async () =>
      (await session.client.listResources()).resources.map(toResource)
    ),
    readList(session, serverId, "프롬프트", async () =>
      (await session.client.listPrompts()).prompts.map(toPrompt)
    ),
  ])

  if (tools.lost || resources.lost || prompts.lost) {
    throw new McpFailure("연결이 끊어졌습니다. 다시 연결하세요.", 409, "session_lost")
  }

  return {
    tools: tools.value,
    resources: resources.value,
    prompts: prompts.value,
    errors: {
      ...(tools.error ? { tools: tools.error } : {}),
      ...(resources.error ? { resources: resources.error } : {}),
      ...(prompts.error ? { prompts: prompts.error } : {}),
    },
  }
}

export async function callTool(serverId: string, name: string, args: Record<string, unknown>) {
  const session = requireSession(serverId)
  try {
    return await session.client.callTool({ name, arguments: args })
  } catch (error) {
    throw failureFrom(error, session, serverId)
  }
}

export async function readResource(serverId: string, uri: string) {
  const session = requireSession(serverId)
  try {
    return await session.client.readResource({ uri })
  } catch (error) {
    throw failureFrom(error, session, serverId)
  }
}

export async function getPrompt(serverId: string, name: string, args: Record<string, string>) {
  const session = requireSession(serverId)
  try {
    return await session.client.getPrompt({ name, arguments: args })
  } catch (error) {
    throw failureFrom(error, session, serverId)
  }
}

async function readList<T>(
  session: Session,
  serverId: string,
  label: string,
  read: () => Promise<T[]>
) {
  try {
    return { value: await read(), error: undefined, lost: false }
  } catch (error) {
    const failure = failureFrom(error, session, serverId)
    return {
      value: [] as T[],
      error: `${label} 목록을 가져오지 못했습니다. ${failure.message}`,
      lost: failure.code === "session_lost",
    }
  }
}

function toTool(tool: { name: string; description?: string; inputSchema?: object }): McpTool {
  return {
    name: tool.name,
    description: tool.description ?? "",
    inputSchema: { ...(tool.inputSchema ?? { type: "object" }) },
  }
}

function toResource(resource: {
  uri: string
  name?: string
  description?: string
  mimeType?: string
}): McpResource {
  return {
    uri: resource.uri,
    name: resource.name || resource.uri,
    description: resource.description ?? "",
    mimeType: resource.mimeType ?? "",
  }
}

function toPrompt(prompt: {
  name: string
  description?: string
  arguments?: { name: string; description?: string; required?: boolean }[]
}): McpPrompt {
  return {
    name: prompt.name,
    description: prompt.description ?? "",
    arguments: (prompt.arguments ?? []).map((argument) => ({
      name: argument.name,
      description: argument.description ?? "",
      required: Boolean(argument.required),
    })),
  }
}

function failureFrom(error: unknown, session?: Session, serverId?: string) {
  if (error instanceof McpFailure) return error
  const text = errorText(error)
  if (/ENOENT/.test(text)) return new McpFailure("명령을 찾을 수 없습니다.", 400)
  if (/ECONNREFUSED|ENOTFOUND|fetch failed|network/i.test(text)) {
    return new McpFailure("서버에 연결할 수 없습니다.", 502)
  }
  if (/not connected|connection closed|aborted|socket hang up/i.test(text)) {
    if (session && serverId) forget(serverId, session)
    return new McpFailure("연결이 끊어졌습니다. 다시 연결하세요.", 409, "session_lost")
  }
  return new McpFailure(text || "MCP 요청에 실패했습니다.", 502)
}

function errorText(error: unknown) {
  if (!(error instanceof Error)) return ""
  const cause = error.cause instanceof Error ? error.cause.message : ""
  return [error.message, cause].filter(Boolean).join(" ")
}
