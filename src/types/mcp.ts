export type McpTransport = "stdio" | "http"

export type McpServerDraft = {
  name: string
  transport: McpTransport
  command: string
  argsText: string
  envText: string
  url: string
  headersText: string
}

export type McpServer = McpServerDraft & {
  id: string
  connected: boolean
}

export type McpTool = {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export type McpResource = {
  uri: string
  name: string
  description: string
  mimeType: string
}

export type McpPromptArgument = {
  name: string
  description: string
  required: boolean
}

export type McpPrompt = {
  name: string
  description: string
  arguments: McpPromptArgument[]
}
