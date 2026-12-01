import { getSupabase } from "@/lib/supabase/client"

let sessionTask: Promise<string> | null = null

export function ensureAnonymousSession() {
  if (!sessionTask) {
    sessionTask = signIn().catch((error: unknown) => {
      sessionTask = null
      throw error
    })
  }
  return sessionTask
}

async function signIn() {
  const supabase = getSupabase()
  const existing = await supabase.auth.getSession()
  const existingUser = existing.data.session?.user
  if (existingUser) return existingUser.id

  const { data, error } = await supabase.auth.signInAnonymously()
  if (error || !data.user) {
    const code = error && "code" in error ? String(error.code) : ""
    if (
      code === "anonymous_provider_disabled" ||
      error?.message.includes("Anonymous sign-ins are disabled")
    ) {
      throw new Error(
        "익명 로그인이 꺼져 있습니다. Supabase 대시보드의 Authentication → Providers에서 Anonymous Sign-Ins를 켠 뒤 다시 시도하세요."
      )
    }
    throw new Error("저장소에 연결하지 못했습니다.")
  }

  return data.user.id
}
