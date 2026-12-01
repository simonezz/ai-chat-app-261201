import { Suspense } from "react"

import { AuthGate } from "@/components/auth/auth-gate"
import { Chat } from "@/components/chat/chat"

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="arcade-chat flex h-dvh items-center justify-center text-sm">
          콩순이톡 불러오는 중...
        </div>
      }
    >
      <AuthGate>
        <Chat />
      </AuthGate>
    </Suspense>
  )
}
