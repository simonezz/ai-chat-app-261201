import type { ChatEvent, ChatMessage } from "@/types/chat"

export function applyChatEvent(message: ChatMessage, event: ChatEvent): ChatMessage {
  if (event.type === "text") return { ...message, content: message.content + event.text }
  if (event.type === "tool") {
    return { ...message, toolCalls: [...(message.toolCalls ?? []), event.call] }
  }
  if (event.type === "tool-result") {
    return {
      ...message,
      toolCalls: (message.toolCalls ?? []).map((call) =>
        call.id === event.id
          ? { ...call, status: event.status, result: event.result, images: event.images }
          : call
      ),
    }
  }
  return message
}

export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: ChatEvent) => void
) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let pending = ""

  const emit = (line: string) => {
    const event = parseChatEvent(line)
    if (event) onEvent(event)
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    pending += decoder.decode(value, { stream: true })
    const lines = pending.split("\n")
    pending = lines.pop() ?? ""
    for (const line of lines) emit(line)
  }

  pending += decoder.decode()
  if (pending.trim()) emit(pending)
}

function parseChatEvent(line: string): ChatEvent | null {
  if (!line.trim()) return null
  try {
    const value = JSON.parse(line) as ChatEvent
    if (!value || typeof value !== "object" || !("type" in value)) return null
    return value
  } catch {
    return null
  }
}
