import type { ChatMessage, ChatSession, ChatStore, ChatToolCall } from "@/types/chat"

export const CHAT_STORAGE_KEY = "ai-chat-store"
const LEGACY_STORAGE_KEY = "ai-chat-history"

export function readLocalChatStore(): ChatStore | null {
  if (typeof window === "undefined") return null

  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY)
    if (raw) {
      const store = normalizeStore(JSON.parse(raw) as unknown)
      if (store) return store
    }
    return readLegacyHistory()
  } catch {
    return null
  }
}

export function clearLocalChatStore() {
  if (typeof window === "undefined") return
  localStorage.removeItem(CHAT_STORAGE_KEY)
  localStorage.removeItem(LEGACY_STORAGE_KEY)
}

export const EMPTY_STORE: ChatStore = {
  version: 1,
  activeSessionId: "pending",
  sessions: [
    {
      id: "pending",
      title: "새 대화",
      createdAt: 0,
      updatedAt: 0,
      messages: [],
    },
  ],
}

export function createEmptyStore(): ChatStore {
  const session = createSession()
  return {
    version: 1,
    activeSessionId: session.id,
    sessions: [session],
  }
}

export function createSession(title = "새 대화"): ChatSession {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    title,
    createdAt: now,
    updatedAt: now,
    messages: [],
  }
}

export function titleFromMessage(content: string) {
  const trimmed = content.trim().replace(/\s+/g, " ")
  if (!trimmed) return "사진 대화"
  return trimmed.length > 28 ? `${trimmed.slice(0, 28)}…` : trimmed
}

function readLegacyHistory(): ChatStore | null {
  const raw = localStorage.getItem(LEGACY_STORAGE_KEY)
  if (!raw) return null

  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return null

    const messages = parsed.filter(isChatMessage)
    const session = createSession(
      messages.find((message) => message.role === "user")?.content
        ? titleFromMessage(
            messages.find((message) => message.role === "user")!.content
          )
        : "이전 대화"
    )
    session.messages = messages
    session.updatedAt = messages.at(-1)?.createdAt ?? session.createdAt

    return {
      version: 1,
      activeSessionId: session.id,
      sessions: [session],
    }
  } catch {
    return null
  }
}

function normalizeStore(value: unknown): ChatStore | null {
  if (!value || typeof value !== "object") return null
  const store = value as Partial<ChatStore>
  if (!Array.isArray(store.sessions) || typeof store.activeSessionId !== "string") {
    return null
  }

  const sessions = store.sessions
    .map(normalizeSession)
    .filter((session): session is ChatSession => Boolean(session))

  if (sessions.length === 0) return createEmptyStore()

  const activeSessionId = sessions.some((session) => session.id === store.activeSessionId)
    ? store.activeSessionId
    : sessions[0].id

  return {
    version: 1,
    activeSessionId,
    sessions: sessions.sort((a, b) => b.updatedAt - a.updatedAt),
  }
}

function normalizeSession(value: unknown): ChatSession | null {
  if (!value || typeof value !== "object") return null
  const session = value as Partial<ChatSession>
  if (
    typeof session.id !== "string" ||
    typeof session.title !== "string" ||
    typeof session.createdAt !== "number" ||
    typeof session.updatedAt !== "number" ||
    !Array.isArray(session.messages)
  ) {
    return null
  }

  return {
    id: session.id,
    title: session.title,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
    messages: session.messages
      .map(normalizeMessage)
      .filter((message): message is ChatMessage => Boolean(message)),
  }
}

function normalizeMessage(value: unknown): ChatMessage | null {
  if (!isChatMessage(value)) return null
  const toolCalls = sanitizeToolCalls(value.toolCalls)
  return toolCalls ? { ...value, toolCalls } : { ...value, toolCalls: undefined }
}

function sanitizeToolCalls(value: unknown): ChatToolCall[] | undefined {
  if (!Array.isArray(value)) return undefined
  const calls = value.filter(isToolCall).map((call) => ({
    ...call,
    args: call.args ?? {},
    images: sanitizeImages(call.images),
  }))
  return calls.length ? calls : undefined
}

function sanitizeImages(value: ChatToolCall["images"]) {
  if (!Array.isArray(value)) return undefined
  const images = value.filter(
    (image) =>
      image &&
      typeof image.mimeType === "string" &&
      typeof image.dataUrl === "string" &&
      image.dataUrl.startsWith("data:image/")
  )
  return images.length ? images : undefined
}

function isToolCall(value: unknown): value is ChatToolCall {
  if (!value || typeof value !== "object") return false
  const call = value as Record<string, unknown>
  return (
    typeof call.id === "string" &&
    typeof call.serverId === "string" &&
    typeof call.serverName === "string" &&
    typeof call.name === "string" &&
    (call.status === "running" || call.status === "done" || call.status === "error") &&
    (!call.args || typeof call.args === "object") &&
    (call.result === undefined || typeof call.result === "string")
  )
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false
  const message = value as Record<string, unknown>
  return (
    typeof message.id === "string" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    typeof message.createdAt === "number"
  )
}
