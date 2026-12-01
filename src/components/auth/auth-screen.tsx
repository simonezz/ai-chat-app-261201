"use client"

import { useState, type FormEvent } from "react"

import { WaterBalloons } from "@/components/chat/water-balloons"
import { Button } from "@/components/ui/button"
import { signIn, signUp } from "@/lib/supabase/session"

const fieldClass =
  "h-10 w-full rounded-xl border-[3px] border-[#1d4e89] bg-white px-3 text-sm text-[#1b3b73] outline-none placeholder:text-[#1b3b73]/45 focus-visible:ring-3 focus-visible:ring-[#1d4e89]/30"
const modeButton = "border-[3px] border-[#1d4e89] bg-[#ffe14a] text-[#1b3b73] shadow-[0_3px_0_#16407a] hover:bg-[#ffe14a]"
const outlineButton = "border-[3px] border-[#1d4e89] bg-white text-[#1b3b73] hover:bg-[#e7f6ff]"

export function AuthScreen() {
  const [mode, setMode] = useState<"login" | "signup">("login")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  function switchMode(next: "login" | "signup") {
    setMode(next)
    setError(null)
    setNotice(null)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    if (mode === "signup" && password !== confirm) {
      setError("비밀번호가 서로 다릅니다.")
      return
    }

    setPending(true)
    try {
      if (mode === "login") {
        await signIn(email.trim(), password)
        return
      }
      const signedIn = await signUp(email.trim(), password)
      if (!signedIn) {
        setMode("login")
        setPassword("")
        setConfirm("")
        setNotice("인증 메일을 보냈습니다. 메일의 링크를 누른 뒤 로그인해 주세요.")
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "인증에 실패했습니다.")
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="arcade-chat relative flex h-dvh items-center justify-center px-4">
      <WaterBalloons variant="sky" />
      <form
        onSubmit={onSubmit}
        className="relative z-10 w-full max-w-sm rounded-[1.75rem] border-4 border-[#1d4e89] bg-[#fff8dc] p-6 text-[#1b3b73] shadow-[0_8px_0_#16407a]"
      >
        <h1 className="arcade-title text-center text-2xl font-semibold">콩순이톡</h1>
        <p className="mt-2 text-center text-sm">회원가입 후 로그인하면 내 채팅방을 쓸 수 있어요.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={mode === "login" ? "default" : "outline"}
            className={mode === "login" ? modeButton : outlineButton}
            onClick={() => switchMode("login")}
          >
            로그인
          </Button>
          <Button
            type="button"
            variant={mode === "signup" ? "default" : "outline"}
            className={mode === "signup" ? modeButton : outlineButton}
            onClick={() => switchMode("signup")}
          >
            회원가입
          </Button>
        </div>
        <label className="mt-4 block text-sm font-medium">
          이메일
          <input
            className={`${fieldClass} mt-1`}
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="mt-3 block text-sm font-medium">
          비밀번호
          <input
            className={`${fieldClass} mt-1`}
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={6}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {mode === "signup" ? (
          <label className="mt-3 block text-sm font-medium">
            비밀번호 확인
            <input
              className={`${fieldClass} mt-1`}
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </label>
        ) : null}
        {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm">{notice}</p> : null}
        <Button type="submit" className={`${modeButton} mt-4 w-full`} disabled={pending}>
          {pending ? "처리 중..." : mode === "login" ? "로그인" : "가입 메일 보내기"}
        </Button>
      </form>
    </div>
  )
}
