"use client"

import { useEffect, useSyncExternalStore } from "react"

import { getAuthSnapshot, loadAuth, subscribeAuth, watchAuth } from "@/lib/supabase/session"

export function useAuth() {
  const snapshot = useSyncExternalStore(subscribeAuth, getAuthSnapshot, () => undefined)

  useEffect(() => {
    watchAuth()
    void loadAuth()
  }, [])

  return { loading: snapshot === undefined, user: snapshot ?? null }
}
