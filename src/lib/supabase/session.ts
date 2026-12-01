import type { User } from "@supabase/supabase-js"

import { getSupabase } from "@/lib/supabase/client"

export type AuthUser = { id: string; email: string }

type AuthSnapshot = AuthUser | null | undefined

let snapshot: AuthSnapshot = undefined
const listeners = new Set<() => void>()
const userListeners = new Set<(user: AuthUser | null) => void>()
let watching = false
let loading: Promise<void> | null = null

function toAuthUser(user: User | null | undefined): AuthUser | null {
  if (!user || user.is_anonymous) return null
  return { id: user.id, email: user.email ?? "" }
}

function setSnapshot(next: AuthSnapshot) {
  snapshot = next
  if (next !== undefined) userListeners.forEach((listener) => listener(next))
  listeners.forEach((listener) => listener())
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getAuthSnapshot() {
  return snapshot
}

export function onAuthUser(listener: (user: AuthUser | null) => void) {
  userListeners.add(listener)
  if (snapshot !== undefined) listener(snapshot)
  return () => userListeners.delete(listener)
}

function dropAnonymous(user: User | null | undefined) {
  if (!user?.is_anonymous) return false
  setSnapshot(null)
  setTimeout(() => {
    void getSupabase().auth.signOut()
  }, 0)
  return true
}

export function watchAuth() {
  if (watching || typeof window === "undefined") return
  watching = true
  getSupabase().auth.onAuthStateChange((_event, session) => {
    const user = session?.user
    if (dropAnonymous(user)) return
    setSnapshot(toAuthUser(user))
  })
}

export function loadAuth() {
  if (typeof window === "undefined") return Promise.resolve()
  if (!loading) {
    loading = getSupabase()
      .auth.getSession()
      .then(({ data }) => {
        const user = data.session?.user
        if (dropAnonymous(user)) return
        setSnapshot(toAuthUser(user))
      })
      .catch((error: unknown) => {
        loading = null
        setSnapshot(null)
        throw error
      })
  }
  return loading
}

export async function requireUser() {
  if (snapshot === undefined) await loadAuth()
  if (!snapshot) throw new Error("로그인이 필요합니다.")
  return snapshot.id
}

export async function authHeader() {
  const { data } = await getSupabase().auth.getSession()
  const token = data.session?.access_token
  const user = data.session?.user
  if (!token || !user || user.is_anonymous) throw new Error("로그인이 필요합니다.")
  return { Authorization: `Bearer ${token}` }
}

export async function signIn(email: string, password: string) {
  const { error } = await getSupabase().auth.signInWithPassword({ email, password })
  if (error) throw new Error(authErrorMessage(error.message))
}

export async function signUp(email: string, password: string) {
  const { data, error } = await getSupabase().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin },
  })
  if (error) throw new Error(authErrorMessage(error.message))
  return Boolean(data.session)
}

export async function signOut() {
  const { error } = await getSupabase().auth.signOut()
  if (error) throw new Error("로그아웃하지 못했습니다.")
  setSnapshot(null)
}

function authErrorMessage(message: string) {
  const text = message.toLowerCase()
  if (text.includes("already registered") || text.includes("already been registered")) {
    return "이미 가입된 이메일입니다."
  }
  if (text.includes("invalid login") || text.includes("invalid credentials")) {
    return "이메일 또는 비밀번호가 올바르지 않습니다."
  }
  if (text.includes("email not confirmed")) {
    return "이메일 인증을 마친 뒤 로그인해 주세요."
  }
  if (text.includes("password")) {
    return "비밀번호는 6자 이상이어야 합니다."
  }
  if (text.includes("rate limit") || text.includes("email rate limit")) {
    return "인증 메일 발송 한도를 초과했습니다. 잠시 후 다시 시도해 주세요."
  }
  if (text.includes("invalid") && text.includes("email")) {
    return "이메일 주소가 올바르지 않습니다."
  }
  if (text.includes("signups not allowed") || text.includes("signup is disabled")) {
    return "이메일 가입이 꺼져 있습니다. Supabase에서 Email 제공자를 켜 주세요."
  }
  if (text.includes("error sending") || text.includes("smtp") || text.includes("confirmation email")) {
    return "인증 메일을 보내지 못했습니다. Supabase 메일 설정을 확인해 주세요."
  }
  return "인증에 실패했습니다. 잠시 후 다시 시도해 주세요."
}
