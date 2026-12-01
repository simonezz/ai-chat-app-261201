"use client"

import { useEffect, useSyncExternalStore } from "react"

import { loadChat, persistChatDiff, reloadChat } from "@/lib/chat-repository"
import { createSession, titleFromMessage } from "@/lib/chat-storage"
import type { ChatMessage, ChatSession, ChatStore } from "@/types/chat"

type ChatSnap = {
  status: "loading" | "ready" | "error"
  error: string | null
  store: ChatStore
}

const emptyStore: ChatStore = {
  version: 1,
  activeSessionId: "",
  sessions: [],
}

const loadingSnap: ChatSnap = { status: "loading", error: null, store: emptyStore }
let snap: ChatSnap = loadingSnap
const listeners = new Set<() => void>()
let lastSaved: ChatStore | null = null
let started = false
let listening = false
let timer: ReturnType<typeof setTimeout> | null = null
let flushing = false
let flushAgain = false

function emit(next: ChatSnap) {
  snap = next
  listeners.forEach((listener) => listener())
}

function subscribe(onStoreChange: () => void) {
  listeners.add(onStoreChange)
  return () => listeners.delete(onStoreChange)
}

function getSnapshot() {
  return snap
}

function getServerSnapshot() {
  return loadingSnap
}

function errorText(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback
}

function startChatSync() {
  if (typeof window === "undefined") return
  if (!listening) {
    listening = true
    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onHide)
  }
  if (started) return
  started = true
  void reloadFromRemote(true)
}

async function reloadFromRemote(initial: boolean) {
  try {
    const store = initial ? await loadChat() : await reloadChat()
    if (!store) return
    if (!initial && (timer || flushing || snap.status !== "ready")) return
    lastSaved = store
    emit({ status: "ready", error: null, store })
  } catch (error) {
    if (initial) started = false
    emit({
      status: snap.status === "ready" && !initial ? "ready" : "error",
      error: errorText(error, "대화를 불러오지 못했습니다."),
      store: snap.status === "ready" && !initial ? snap.store : emptyStore,
    })
  }
}

function onFocus() {
  if (snap.status !== "ready" || timer || flushing) return
  void reloadFromRemote(false)
}

function onHide() {
  if (document.visibilityState === "hidden") void flushChatPersist()
}

function schedulePersist() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    void flushChatPersist()
  }, 300)
}

export async function flushChatPersist() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (snap.status !== "ready") return
  flushAgain = true
  if (flushing) return
  flushing = true
  try {
    while (flushAgain) {
      flushAgain = false
      const store = snap.store
      await persistChatDiff(lastSaved, store)
      if (snap.store === store) lastSaved = store
      else flushAgain = true
    }
    if (snap.error) emit({ ...snap, error: null })
  } catch (error) {
    emit({
      ...snap,
      error: errorText(error, "대화를 저장하지 못했습니다."),
    })
  } finally {
    flushing = false
  }
}

function commit(updater: (prev: ChatStore) => ChatStore, when: "now" | "soon") {
  if (snap.status !== "ready") return
  emit({ status: "ready", error: null, store: updater(snap.store) })
  if (when === "now") void flushChatPersist()
  else schedulePersist()
}

export function retryChat() {
  if (snap.status === "ready") {
    if (snap.error) void flushChatPersist()
    return
  }
  started = false
  emit(loadingSnap)
  startChatSync()
}

export function useChatSessions() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  useEffect(() => {
    startChatSync()
  }, [])

  const store = current.store
  const activeSession =
    store.sessions.find((session) => session.id === store.activeSessionId) ??
    store.sessions[0]

  function setActiveSession(sessionId: string) {
    commit((prev) => ({ ...prev, activeSessionId: sessionId }), "now")
  }

  function createNewSession() {
    const session = createSession()
    commit(
      (prev) => ({
        ...prev,
        activeSessionId: session.id,
        sessions: [session, ...prev.sessions.filter((item) => item.id !== "pending")],
      }),
      "now"
    )
    return session.id
  }

  function deleteSession(sessionId: string) {
    commit((prev) => {
      const remaining = prev.sessions.filter((session) => session.id !== sessionId)
      if (remaining.length === 0) {
        const session = createSession()
        return { version: 1, activeSessionId: session.id, sessions: [session] }
      }
      return {
        ...prev,
        activeSessionId:
          prev.activeSessionId === sessionId ? remaining[0].id : prev.activeSessionId,
        sessions: remaining,
      }
    }, "now")
  }

  function setMessages(updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) {
    commit((prev) => {
      const sessions = prev.sessions.map((session) => {
        if (session.id !== prev.activeSessionId) return session
        const messages = typeof updater === "function" ? updater(session.messages) : updater
        const firstUser = messages.find((message) => message.role === "user")
        const shouldRename = session.title === "새 대화" || session.title === "이전 대화"
        return {
          ...session,
          messages,
          updatedAt: Date.now(),
          title:
            shouldRename && firstUser
              ? titleFromMessage(firstUser.content || firstUser.attachments?.[0]?.name || "")
              : session.title,
        }
      })
      return {
        ...prev,
        sessions: sessions.sort((a, b) => b.updatedAt - a.updatedAt),
      }
    }, "soon")
  }

  function clearActiveMessages() {
    setMessages([])
    void flushChatPersist()
  }

  return {
    ready: current.status === "ready",
    error: current.error,
    retry: retryChat,
    sessions: store.sessions as ChatSession[],
    activeSession,
    messages: activeSession?.messages ?? [],
    setActiveSession,
    createNewSession,
    deleteSession,
    setMessages,
    clearActiveMessages,
  }
}
