import { Suspense } from "react"

import { Chat } from "@/components/chat/chat"

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="arcade-chat flex h-dvh items-center justify-center text-sm">
          콩순이 채팅 불러오는 중...
        </div>
      }
    >
      <Chat />
    </Suspense>
  )
}
