export type ChatRole = "user" | "assistant"

export type ChatAttachment = {
  id: string
  mimeType: string
  dataUrl: string
  name: string
}

export type ChatToolStatus = "running" | "done" | "error"

export type ChatToolImage = {
  mimeType: string
  dataUrl: string
}

export type ChatToolCall = {
  id: string
  serverId: string
  serverName: string
  name: string
  args: Record<string, unknown>
  status: ChatToolStatus
  result?: string
  images?: ChatToolImage[]
}

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "tool"; call: ChatToolCall }
  | {
      type: "tool-result"
      id: string
      status: "done" | "error"
      result: string
      images?: ChatToolImage[]
    }
  | { type: "error"; message: string }

export type ChatMessage = {
  id: string
  role: ChatRole
  content: string
  createdAt: number
  attachments?: ChatAttachment[]
  toolCalls?: ChatToolCall[]
}

export type ChatSession = {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: ChatMessage[]
}

export type ChatStore = {
  version: 1
  activeSessionId: string
  sessions: ChatSession[]
}
