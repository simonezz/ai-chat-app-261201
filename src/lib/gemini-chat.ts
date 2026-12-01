import {
  FunctionCallingConfigMode,
  GoogleGenAI,
  type FunctionCall,
  type GenerateContentResponse,
  type Part,
} from "@google/genai"

import { loadToolBindings, runBoundTool, type ToolBinding } from "@/lib/mcp-chat-tools"
import { dataUrlToBase64 } from "@/lib/data-url"
import type { ChatEvent, ChatToolCall } from "@/types/chat"
import type { McpServer, McpTransport } from "@/types/mcp"

type IncomingAttachment = {
  mimeType: string
  dataUrl: string
}

type IncomingMessage = {
  role: "user" | "assistant"
  content: string
  attachments?: IncomingAttachment[]
}

type ChatServer = McpServer

const MAX_RETRIES = 3
const RETRY_DELAY_MS = 1200
const MAX_TOOL_ROUNDS = 3

export function createChatStream({
  apiKey,
  model,
  messages,
  servers,
}: {
  apiKey: string
  model: string
  messages: IncomingMessage[]
  servers: ChatServer[]
}) {
  const encoder = new TextEncoder()
  return new ReadableStream({
    async start(controller) {
      const send = (event: ChatEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
      }
      try {
        await runChat({ apiKey, model, messages, servers, send })
      } catch (error) {
        send({ type: "error", message: formatError(error) })
      } finally {
        controller.close()
      }
    },
  })
}

async function runChat({
  apiKey,
  model,
  messages,
  servers,
  send,
}: {
  apiKey: string
  model: string
  messages: IncomingMessage[]
  servers: ChatServer[]
  send: (event: ChatEvent) => void
}) {
  const lastMessage = messages[messages.length - 1]
  if (!lastMessage) throw new Error("messages가 필요합니다.")
  const history = messages.slice(0, -1).map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: toParts(message),
  }))
  const message = toParts(lastMessage)
  const { bindings, declarations } = await loadToolBindings(servers)
  const ai = new GoogleGenAI({
    apiKey,
    ...(declarations.length ? { apiVersion: "v1beta" } : {}),
  })
  const chat = ai.chats.create({
    model,
    history,
    config: declarations.length ? { tools: [{ functionDeclarations: declarations }] } : undefined,
  })

  let stream = await createStreamWithRetry(() => chat.sendMessageStream({ message }))
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const calls = await consume(stream, (text) => send({ type: "text", text }))
    if (calls.length === 0) return

    const responses: Part[] = []
    for (const call of calls) {
      const binding = bindings.find((item) => item.alias === call.name)
      const toolCall = toolCallFrom(call, binding)
      send({ type: "tool", call: toolCall })
      const result = binding
        ? await runBoundTool(bindings, binding.alias, toolCall.args)
        : { ok: false, text: "알 수 없는 도구입니다.", images: [] }
      send({
        type: "tool-result",
        id: toolCall.id,
        status: result.ok ? "done" : "error",
        result: result.text,
        ...(result.images?.length ? { images: result.images } : {}),
      })
      responses.push({
        functionResponse: {
          id: call.id,
          name: call.name,
          response: result.ok ? { output: result.text } : { error: result.text },
        },
      })
    }

    const forceText = round === MAX_TOOL_ROUNDS - 1
    stream = await chat.sendMessageStream(
      forceText
        ? {
            message: responses,
            config: {
              toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } },
            },
          }
        : { message: responses }
    )
    if (forceText) {
      await consume(stream, (text) => send({ type: "text", text }))
      return
    }
  }
}

async function consume(stream: AsyncGenerator<GenerateContentResponse>, onText: (text: string) => void) {
  const calls = new Map<string, FunctionCall>()
  for await (const chunk of stream) {
    const text = chunkText(chunk)
    if (text) onText(text)
    for (const call of chunk.functionCalls ?? []) {
      if (!call.name) continue
      const key = call.id || `${call.name}:${JSON.stringify(call.args ?? {})}`
      calls.set(key, call)
    }
  }

  const unique = new Map<string, FunctionCall>()
  for (const call of calls.values()) {
    const key = `${call.name}:${JSON.stringify(call.args ?? {})}`
    const current = unique.get(key)
    if (!current?.id) unique.set(key, call)
  }
  return [...unique.values()]
}

function chunkText(chunk: GenerateContentResponse) {
  try {
    return chunk.text ?? ""
  } catch {
    return ""
  }
}

function toolCallFrom(call: FunctionCall, binding: ToolBinding | undefined): ChatToolCall {
  return {
    id: crypto.randomUUID(),
    serverId: binding?.serverId ?? "",
    serverName: binding?.serverName ?? "MCP",
    name: binding?.toolName ?? call.name ?? "tool",
    args: call.args && typeof call.args === "object" ? call.args : {},
    status: "running",
  }
}

function toParts(message: IncomingMessage): Part[] {
  const parts: Part[] = []
  if (message.content.trim()) parts.push({ text: message.content.trim() })

  for (const attachment of message.attachments ?? []) {
    if (!attachment?.dataUrl || !attachment.mimeType) continue
    parts.push({
      inlineData: {
        mimeType: attachment.mimeType,
        data: dataUrlToBase64(attachment.dataUrl),
      },
    })
  }

  if (parts.length === 0) {
    parts.push({ text: message.role === "user" ? "이 이미지를 설명해 주세요." : "(응답 없음)" })
  }
  return parts
}

async function createStreamWithRetry(send: () => Promise<AsyncGenerator<GenerateContentResponse>>) {
  let lastError: unknown
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await send()
    } catch (error) {
      lastError = error
      const status = getErrorStatus(error)
      const retryable = status === 503 || status === 429
      if (!retryable || attempt === MAX_RETRIES) throw error
      await sleep(RETRY_DELAY_MS * attempt)
    }
  }
  throw lastError
}

export function formatError(error: unknown): string {
  const status = getErrorStatus(error)
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "알 수 없는 오류가 발생했습니다."
  const nested = extractNestedMessage(raw)

  if (status === 503 || /high demand|UNAVAILABLE/i.test(nested)) {
    return "Gemini 모델이 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해 주세요."
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(nested)) {
    return "요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요."
  }
  if (status === 401 || status === 403 || /API key|PERMISSION/i.test(nested)) {
    return "Gemini API 키가 유효하지 않습니다."
  }
  if (/not found|NOT_FOUND|model/i.test(nested) && status === 404) {
    return "모델을 찾을 수 없습니다. GEMINI_MODEL 값을 확인해 주세요."
  }
  return nested || "요청에 실패했습니다."
}

function getErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined
  if ("status" in error && typeof error.status === "number") return error.status
  return undefined
}

function extractNestedMessage(raw: string): string {
  try {
    const outer = JSON.parse(raw) as { error?: { message?: string } }
    if (typeof outer.error?.message === "string") {
      try {
        const inner = JSON.parse(outer.error.message) as { error?: { message?: string } }
        if (typeof inner.error?.message === "string") return inner.error.message
      } catch {
        return outer.error.message
      }
    }
  } catch {
    // plain text
  }
  return raw
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export function readServers(value: unknown): McpServer[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return []
    const server = item as Record<string, unknown>
    if (typeof server.id !== "string" || !server.id.trim()) return []
    const transport: McpTransport | null =
      server.transport === "stdio" || server.transport === "http" ? server.transport : null
    if (!transport) return []
    return [
      {
        id: server.id,
        name: typeof server.name === "string" ? server.name : server.id,
        transport,
        command: text(server.command),
        argsText: text(server.argsText),
        envText: text(server.envText),
        url: text(server.url),
        headersText: text(server.headersText),
        connected: false,
      },
    ]
  }).slice(0, 20)
}

function text(value: unknown) {
  return typeof value === "string" ? value : ""
}
