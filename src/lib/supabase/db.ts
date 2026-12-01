import { getSupabase } from "@/lib/supabase/client"

type DbError = { message: string; code?: string } | null

export function fail(error: DbError, fallback: string) {
  if (!error) return
  if (/payload|too large|request entity|413/i.test(error.message)) {
    throw new Error("저장 공간이 부족합니다. 이미지 수를 줄이거나 오래된 대화를 삭제해 주세요.")
  }
  throw new Error(fallback)
}

export type PreferencePatch = {
  active_session_id?: string | null
  selected_server_id?: string | null
  inspector_ready?: boolean
}

export async function patchPreferences(userId: string, patch: PreferencePatch) {
  const supabase = getSupabase()
  const existing = await supabase
    .from("user_preferences")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle()
  fail(existing.error, "설정을 저장하지 못했습니다.")

  if (!existing.data) {
    const inserted = await supabase
      .from("user_preferences")
      .insert({ user_id: userId, ...patch })
    if (inserted.error?.code === "23505") {
      const updated = await supabase.from("user_preferences").update(patch).eq("user_id", userId)
      fail(updated.error, "설정을 저장하지 못했습니다.")
      return
    }
    fail(inserted.error, "설정을 저장하지 못했습니다.")
    return
  }

  const updated = await supabase.from("user_preferences").update(patch).eq("user_id", userId)
  fail(updated.error, "설정을 저장하지 못했습니다.")
}

export function toIso(ms: number) {
  return new Date(ms).toISOString()
}

export function toMs(value: string) {
  return new Date(value).getTime()
}
