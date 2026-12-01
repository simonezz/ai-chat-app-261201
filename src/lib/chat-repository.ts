import type { ChatMessage, ChatSession, ChatStore, ChatToolCall } from "@/types/chat"
import { createEmptyStore, clearLocalChatStore, readLocalChatStore } from "@/lib/chat-storage"
import { fail, patchPreferences, toIso, toMs } from "@/lib/supabase/db"
import { getSupabase } from "@/lib/supabase/client"
import { ensureAnonymousSession } from "@/lib/supabase/session"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type SessionRow = {
  id: string
  title: string
  created_at: string
  updated_at: string
}

type MessageRow = {
  id: string
  session_id: string
  role: "user" | "assistant"
  content: string
  created_at: string
  attachments: ChatMessage["attachments"] | null
  tool_calls: ChatToolCall[] | null
  position: number
}

export async function loadChat(): Promise<ChatStore> {
  const userId = await ensureAnonymousSession()
  const remote = await fetchChat(userId)
  if (remote) {
    clearLocalChatStore()
    return remote
  }

  const initial = withIds(readLocalChatStore() ?? createEmptyStore())
  await replaceChat(userId, initial)
  clearLocalChatStore()
  return initial
}

export async function reloadChat(): Promise<ChatStore | null> {
  const userId = await ensureAnonymousSession()
  return fetchChat(userId)
}

export async function persistChatDiff(previous: ChatStore | null, next: ChatStore) {
  const userId = await ensureAnonymousSession()
  const prevSessions = new Map((previous?.sessions ?? []).map((session) => [session.id, session]))
  const removed = [...prevSessions.keys()].filter(
    (id) => !next.sessions.some((session) => session.id === id)
  )

  const changedSessions = next.sessions.filter((session) =>
    sessionChanged(prevSessions.get(session.id), session)
  )
  if (changedSessions.length) {
    const saved = await getSupabase()
      .from("chat_sessions")
      .upsert(changedSessions.map((session) => sessionRow(userId, session)))
    fail(saved.error, "대화를 저장하지 못했습니다.")
  }

  for (const session of next.sessions) {
    await persistMessages(userId, session, prevSessions.get(session.id)?.messages ?? [])
  }

  if (!previous || previous.activeSessionId !== next.activeSessionId) {
    await patchPreferences(userId, { active_session_id: next.activeSessionId })
  }

  if (removed.length) {
    const deleted = await getSupabase()
      .from("chat_sessions")
      .delete()
      .in("id", removed)
      .eq("user_id", userId)
    fail(deleted.error, "대화를 저장하지 못했습니다.")
  }
}

async function replaceChat(userId: string, store: ChatStore) {
  const sessions = await getSupabase()
    .from("chat_sessions")
    .upsert(store.sessions.map((session) => sessionRow(userId, session)))
  fail(sessions.error, "대화를 저장하지 못했습니다.")

  const messages = store.sessions.flatMap((session) =>
    session.messages.map((message, position) => messageRow(userId, session.id, message, position))
  )
  if (messages.length) {
    const saved = await getSupabase().from("chat_messages").upsert(messages)
    fail(saved.error, "대화를 저장하지 못했습니다.")
  }

  await patchPreferences(userId, { active_session_id: store.activeSessionId })
}

async function fetchChat(userId: string): Promise<ChatStore | null> {
  const sessionsResult = await getSupabase()
    .from("chat_sessions")
    .select("id, title, created_at, updated_at")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
  fail(sessionsResult.error, "대화를 불러오지 못했습니다.")

  const sessionRows = (sessionsResult.data ?? []) as SessionRow[]
  if (!sessionRows.length) return null

  const messagesResult = await getSupabase()
    .from("chat_messages")
    .select("id, session_id, role, content, created_at, attachments, tool_calls, position")
    .eq("user_id", userId)
    .in(
      "session_id",
      sessionRows.map((session) => session.id)
    )
  fail(messagesResult.error, "대화를 불러오지 못했습니다.")

  const prefs = await getSupabase()
    .from("user_preferences")
    .select("active_session_id")
    .eq("user_id", userId)
    .maybeSingle()
  fail(prefs.error, "대화를 불러오지 못했습니다.")

  const grouped = new Map<string, MessageRow[]>()
  for (const row of (messagesResult.data ?? []) as MessageRow[]) {
    const list = grouped.get(row.session_id) ?? []
    list.push(row)
    grouped.set(row.session_id, list)
  }

  const sessions = sessionRows.map((row) => {
    const messages = (grouped.get(row.id) ?? [])
      .sort((a, b) => a.position - b.position)
      .map(messageFromRow)
    return sessionFromRow(row, messages)
  })
  const preferred = prefs.data?.active_session_id
  const activeSessionId =
    typeof preferred === "string" && sessions.some((session) => session.id === preferred)
      ? preferred
      : sessions[0].id

  return { version: 1, activeSessionId, sessions }
}

async function persistMessages(userId: string, session: ChatSession, previous: ChatMessage[]) {
  const previousById = new Map(previous.map((message, index) => [message.id, { message, index }]))
  const nextIds = new Set(session.messages.map((message) => message.id))
  const removed = [...previousById.keys()].filter((id) => !nextIds.has(id))
  if (removed.length) {
    const deleted = await getSupabase()
      .from("chat_messages")
      .delete()
      .in("id", removed)
      .eq("user_id", userId)
    fail(deleted.error, "대화를 저장하지 못했습니다.")
  }

  const changed = session.messages.flatMap((message, position) => {
    const prev = previousById.get(message.id)
    if (
      prev &&
      !messageChanged(prev.message, message, prev.index, position)
    ) {
      return []
    }
    return [messageRow(userId, session.id, message, position)]
  })
  if (!changed.length) return

  const saved = await getSupabase().from("chat_messages").upsert(changed)
  fail(saved.error, "대화를 저장하지 못했습니다.")
}

function sessionChanged(previous: ChatSession | undefined, next: ChatSession) {
  if (!previous) return true
  return (
    previous.title !== next.title ||
    previous.createdAt !== next.createdAt ||
    previous.updatedAt !== next.updatedAt
  )
}

function messageChanged(
  previous: ChatMessage,
  next: ChatMessage,
  previousPosition: number,
  position: number
) {
  return (
    previous.role !== next.role ||
    previous.content !== next.content ||
    previous.createdAt !== next.createdAt ||
    previousPosition !== position ||
    JSON.stringify(previous.attachments ?? null) !== JSON.stringify(next.attachments ?? null) ||
    JSON.stringify(previous.toolCalls ?? null) !== JSON.stringify(next.toolCalls ?? null)
  )
}

function sessionRow(userId: string, session: ChatSession) {
  return {
    id: session.id,
    user_id: userId,
    title: session.title,
    created_at: toIso(session.createdAt),
    updated_at: toIso(session.updatedAt),
  }
}

function messageRow(userId: string, sessionId: string, message: ChatMessage, position: number) {
  return {
    id: message.id,
    session_id: sessionId,
    user_id: userId,
    role: message.role,
    content: message.content,
    created_at: toIso(message.createdAt),
    attachments: message.attachments ?? null,
    tool_calls: message.toolCalls ?? null,
    position,
  }
}

function sessionFromRow(row: SessionRow, messages: ChatMessage[]): ChatSession {
  return {
    id: row.id,
    title: row.title,
    createdAt: toMs(row.created_at),
    updatedAt: toMs(row.updated_at),
    messages,
  }
}

function messageFromRow(row: MessageRow): ChatMessage {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: toMs(row.created_at),
    attachments: row.attachments ?? undefined,
    toolCalls: row.tool_calls ?? undefined,
  }
}

function withIds(store: ChatStore): ChatStore {
  let activeSessionId = store.activeSessionId
  const sessions = store.sessions.map((session) => {
    const id = UUID_RE.test(session.id) ? session.id : crypto.randomUUID()
    if (session.id === store.activeSessionId) activeSessionId = id
    return {
      ...session,
      id,
      messages: session.messages.map((message) =>
        UUID_RE.test(message.id) ? message : { ...message, id: crypto.randomUUID() }
      ),
    }
  })

  if (!sessions.length) return createEmptyStore()
  if (!sessions.some((session) => session.id === activeSessionId)) {
    activeSessionId = sessions[0].id
  }
  return { version: 1, activeSessionId, sessions }
}
