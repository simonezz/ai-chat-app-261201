"use client"

import { useEffect, useSyncExternalStore } from "react"

import { loadInspector, reloadInspector, saveInspector } from "@/lib/inspector-repository"
import { onAuthUser } from "@/lib/supabase/session"
import type { InspectorStore } from "@/lib/mcp-storage"

type InspectorSnap = {
  status: "loading" | "ready" | "error" | "signedOut"
  error: string | null
  store: InspectorStore
}

const emptyStore: InspectorStore = { servers: [], selectedId: null }
const loadingSnap: InspectorSnap = { status: "loading", error: null, store: emptyStore }
let snap: InspectorSnap = loadingSnap
const listeners = new Set<() => void>()
let started = false
let listening = false
let writing = false
let writeAgain = false
let activeUserId: string | null | undefined

function emit(next: InspectorSnap) {
  snap = next
  listeners.forEach((listener) => listener())
}

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  return () => listeners.delete(onChange)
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

function applyUser(userId: string | null) {
  if (typeof window === "undefined") return
  if (activeUserId === userId && (userId === null ? snap.status === "signedOut" : started)) return
  activeUserId = userId
  started = false
  if (!userId) {
    emit({ status: "signedOut", error: null, store: emptyStore })
    return
  }
  emit(loadingSnap)
  startInspectorSync()
}

function startInspectorSync() {
  if (typeof window === "undefined" || !activeUserId) return
  if (!listening) {
    listening = true
    window.addEventListener("focus", onFocus)
  }
  if (started) return
  started = true
  void reloadFromRemote(true)
}

onAuthUser((user) => applyUser(user?.id ?? null))

async function reloadFromRemote(initial: boolean) {
  const userId = activeUserId
  try {
    const store = initial ? await loadInspector() : await reloadInspector()
    if (activeUserId !== userId) return
    if (!store) return
    if (!initial && (writing || snap.status !== "ready")) return
    emit({ status: "ready", error: null, store })
  } catch (error) {
    if (activeUserId !== userId) return
    if (initial) started = false
    emit({
      status: snap.status === "ready" && !initial ? "ready" : "error",
      error: errorText(error, "서버 설정을 불러오지 못했습니다."),
      store: snap.status === "ready" && !initial ? snap.store : emptyStore,
    })
  }
}

function onFocus() {
  if (snap.status !== "ready" || writing) return
  void reloadFromRemote(false)
}

async function persist(store: InspectorStore) {
  const userId = activeUserId
  if (!userId) return
  writeAgain = true
  if (writing) return
  writing = true
  try {
    while (writeAgain) {
      writeAgain = false
      const current = snap.store
      await saveInspector(current)
      if (activeUserId !== userId) return
      if (snap.store !== current) writeAgain = true
      else if (snap.error) emit({ ...snap, error: null })
    }
  } catch (error) {
    if (activeUserId !== userId) return
    if (snap.store === store || snap.store) {
      emit({
        ...snap,
        error: errorText(error, "서버 설정을 저장하지 못했습니다."),
      })
    }
  } finally {
    writing = false
  }
}

function commit(next: InspectorStore) {
  if (snap.status !== "ready") return
  emit({ status: "ready", error: null, store: next })
  void persist(next)
}

export function retryInspector() {
  if (!activeUserId) return
  if (snap.status === "ready") {
    if (snap.error) void persist(snap.store)
    return
  }
  started = false
  emit(loadingSnap)
  startInspectorSync()
}

export function useInspectorStore() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  useEffect(() => {
    if (activeUserId) startInspectorSync()
  }, [])

  return {
    ...current.store,
    ready: current.status === "ready",
    error: current.error,
    retry: retryInspector,
    commit,
  }
}
