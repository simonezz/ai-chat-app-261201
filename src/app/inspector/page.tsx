import type { Metadata } from "next"
import { Suspense } from "react"

import { AuthGate } from "@/components/auth/auth-gate"
import { Inspector } from "@/components/inspector/inspector"

export const metadata: Metadata = {
  title: "MCP 인스펙터",
  description: "MCP 서버를 추가하고 Tools, Resources, Prompts를 검사합니다.",
}

export default function InspectorPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh items-center justify-center text-sm text-[#f7f6f2]">
          인스펙터 불러오는 중...
        </div>
      }
    >
      <AuthGate>
        <Inspector />
      </AuthGate>
    </Suspense>
  )
}
