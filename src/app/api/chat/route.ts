import { createChatStream, readServers } from "@/lib/gemini-chat"
import { requireRequestUser } from "@/lib/supabase/request-user"

type IncomingAttachment = {
  mimeType: string
  dataUrl: string
}

type IncomingMessage = {
  role: "user" | "assistant"
  content: string
  attachments?: IncomingAttachment[]
}

export async function POST(request: Request) {
  const user = await requireRequestUser(request)
  if (!user) return Response.json({ error: "로그인이 필요합니다." }, { status: 401 })

  const apiKey = process.env.GEMINI_API_KEY
  const model = process.env.GEMINI_MODEL

  if (!apiKey || !model) {
    return Response.json(
      { error: "GEMINI_API_KEY 또는 GEMINI_MODEL이 설정되지 않았습니다." },
      { status: 500 }
    )
  }

  let body: { messages?: IncomingMessage[]; servers?: unknown }
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 400 })
  }

  const messages = body.messages
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "messages가 필요합니다." }, { status: 400 })
  }

  const lastMessage = messages[messages.length - 1]
  const hasText = Boolean(lastMessage?.content?.trim())
  const hasAttachments = Boolean(lastMessage?.attachments?.length)

  if (!lastMessage || lastMessage.role !== "user" || (!hasText && !hasAttachments)) {
    return Response.json(
      { error: "텍스트 또는 이미지가 포함된 사용자 메시지가 필요합니다." },
      { status: 400 }
    )
  }

  const readable = createChatStream({
    apiKey,
    model,
    messages,
    servers: readServers(body.servers),
  })

  return new Response(readable, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  })
}
