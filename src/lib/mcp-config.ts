import type { McpServer, McpServerDraft, McpTransport } from "@/types/mcp"

export const emptyServerDraft: McpServerDraft = {
  name: "",
  transport: "stdio",
  command: "",
  argsText: "",
  envText: "",
  url: "",
  headersText: "",
}

export const sampleServers: McpServer[] = [
  {
    id: "sample-filesystem",
    name: "filesystem",
    transport: "stdio",
    command: "npx",
    argsText: "-y\n@modelcontextprotocol/server-filesystem\n.",
    envText: "",
    url: "",
    headersText: "",
    connected: false,
  },
  {
    id: "sample-remote",
    name: "remote-api",
    transport: "http",
    command: "",
    argsText: "",
    envText: "",
    url: "http://127.0.0.1:3001/mcp",
    headersText: "Authorization: Bearer <token>",
    connected: false,
  },
]

const HTTP_TRANSPORTS = new Set([
  "http",
  "streamable-http",
  "streamable_http",
  "streamablehttp",
])

export function endpointLabel(server: McpServerDraft) {
  if (server.transport === "http") return server.url.trim() || "URL 없음"
  const args = parseArgs(server.argsText)
  return [server.command.trim(), ...args].filter(Boolean).join(" ") || "명령 없음"
}

export function draftError(
  draft: McpServerDraft,
  servers: McpServer[],
  currentId?: string
) {
  const name = draft.name.trim()
  if (!name) return "서버 이름을 입력하세요."
  if (servers.some((server) => server.id !== currentId && server.name.trim() === name)) {
    return "같은 이름의 서버가 이미 있습니다."
  }

  try {
    if (draft.transport === "stdio") {
      if (!draft.command.trim()) return "STDIO 명령을 입력하세요."
      parseEnv(draft.envText)
      return null
    }

    const urlError = validateUrl(draft.url)
    if (urlError) return urlError
    parseHeaders(draft.headersText)
    return null
  } catch (error) {
    return error instanceof Error ? error.message : "설정을 확인하세요."
  }
}

export function serversToJson(servers: McpServer[]) {
  const mcpServers: Record<string, Record<string, unknown>> = {}

  for (const server of servers) {
    const name = server.name.trim()
    if (server.transport === "http") {
      const headers = parseHeaders(server.headersText)
      mcpServers[name] = {
        url: server.url.trim(),
        ...(Object.keys(headers).length ? { headers } : {}),
      }
      continue
    }

    const args = parseArgs(server.argsText)
    const env = parseEnv(server.envText)
    mcpServers[name] = {
      command: server.command.trim(),
      ...(args.length ? { args } : {}),
      ...(Object.keys(env).length ? { env } : {}),
    }
  }

  return { mcpServers }
}

export function serversFromJsonText(text: string) {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error("JSON 형식이 올바르지 않습니다.")
  }
  return serversFromJson(raw)
}

function serversFromJson(raw: unknown): McpServer[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("JSON 객체여야 합니다.")
  }

  const source = (raw as Record<string, unknown>).mcpServers
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throw new Error("최상위에 mcpServers 객체가 필요합니다.")
  }

  return Object.entries(source).map(([name, value]) => serverFromEntry(name, value))
}

function serverFromEntry(name: string, value: unknown): McpServer {
  const label = name.trim()
  if (!label) throw new Error("서버 이름이 비어 있습니다.")
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`"${label}" 설정은 객체여야 합니다.`)
  }

  const item = value as Record<string, unknown>
  const transport = transportOf(label, item)
  const command = typeof item.command === "string" ? item.command : ""
  const url = typeof item.url === "string" ? item.url : ""

  if (transport === "stdio" && !command.trim()) {
    throw new Error(`"${label}"에 command가 필요합니다.`)
  }
  if (transport === "http" && !url.trim()) {
    throw new Error(`"${label}"에 url이 필요합니다.`)
  }

  return {
    id: crypto.randomUUID(),
    name: label,
    transport,
    command,
    argsText: readArgs(label, item.args).join("\n"),
    envText: formatEnv(readStringMap(label, item.env, "env")),
    url,
    headersText: formatHeaders(readStringMap(label, item.headers, "headers")),
    connected: false,
  }
}

function transportOf(name: string, item: Record<string, unknown>): McpTransport {
  const kind = String(item.type ?? item.transport ?? "").trim().toLowerCase()
  if (kind === "sse") throw new Error(`"${name}"의 SSE는 지원하지 않습니다.`)
  if (HTTP_TRANSPORTS.has(kind)) return "http"
  if (kind === "stdio") return "stdio"
  if (kind) throw new Error(`"${name}"의 transport "${kind}"는 지원하지 않습니다.`)
  if (typeof item.url === "string" && item.url.trim()) return "http"
  if (typeof item.command === "string" && item.command.trim()) return "stdio"
  throw new Error(`"${name}"에 command 또는 url이 필요합니다.`)
}

function readArgs(name: string, value: unknown) {
  if (value == null) return []
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`"${name}"의 args는 문자열 배열이어야 합니다.`)
  }
  return value
}

function readStringMap(name: string, value: unknown, field: string) {
  if (value == null) return {}
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`"${name}"의 ${field}는 객체여야 합니다.`)
  }

  const record: Record<string, string> = {}
  for (const [key, item] of Object.entries(value)) {
    if (typeof item !== "string") {
      throw new Error(`"${name}"의 ${field}.${key} 값은 문자열이어야 합니다.`)
    }
    record[key] = item
  }
  return record
}

export function readTransport(server: McpServerDraft) {
  if (server.transport === "http") {
    const urlError = validateUrl(server.url)
    if (urlError) throw new Error(urlError)
    return {
      transport: "http" as const,
      url: server.url.trim(),
      headers: withCloudflareHeaderAliases(parseHeaders(server.headersText)),
    }
  }

  if (!server.command.trim()) throw new Error("STDIO 명령을 입력하세요.")
  return {
    transport: "stdio" as const,
    command: server.command.trim(),
    args: parseArgs(server.argsText),
    env: parseEnv(server.envText),
  }
}

function parseArgs(text: string) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

function parseEnv(text: string) {
  return parsePairs(text, "=", "환경 변수 형식이 아닙니다")
}

function withCloudflareHeaderAliases(headers: Record<string, string>) {
  const next = { ...headers }
  copyHeader(next, "CLOUDFLARE_ACCOUNT_ID", "x-cloudflare-account-id")
  copyHeader(next, "CLOUDFLARE_API_TOKEN", "x-cloudflare-api-token")
  return next
}

function copyHeader(headers: Record<string, string>, from: string, to: string) {
  if (headerValue(headers, to)) return
  const value = headerValue(headers, from)
  if (value) headers[to] = value
}

function headerValue(headers: Record<string, string>, name: string) {
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase())
  return found?.[1]
}

function parseHeaders(text: string) {
  const headers: Record<string, string> = {}
  for (const [index, line] of text.split("\n").entries()) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const colon = trimmed.indexOf(":")
    const separator = colon > 0 ? colon : trimmed.indexOf("=")
    if (separator <= 0) {
      throw new Error(`${index + 1}번째 헤더 형식이 아닙니다: ${trimmed}`)
    }
    headers[trimmed.slice(0, separator).trim()] = trimmed.slice(separator + 1).trim()
  }
  return headers
}

function parsePairs(text: string, separator: string, message: string) {
  const record: Record<string, string> = {}
  for (const [index, line] of text.split("\n").entries()) {
    const trimmed = line.trim()
    if (!trimmed) continue
    const at = trimmed.indexOf(separator)
    if (at <= 0) throw new Error(`${index + 1}번째 ${message}: ${trimmed}`)
    record[trimmed.slice(0, at).trim()] = trimmed.slice(at + separator.length)
  }
  return record
}

function formatEnv(env: Record<string, string>) {
  return Object.entries(env)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n")
}

function formatHeaders(headers: Record<string, string>) {
  return Object.entries(headers)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n")
}

function validateUrl(value: string) {
  const url = value.trim()
  if (!url) return "URL을 입력하세요."
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "http 또는 https URL만 사용할 수 있습니다."
    }
  } catch {
    return "URL 형식이 올바르지 않습니다."
  }
  return null
}
