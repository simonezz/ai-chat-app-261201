"use client"

import type { ReactNode } from "react"

import { AuthScreen } from "@/components/auth/auth-screen"
import { WaterBalloons } from "@/components/chat/water-balloons"
import { useAuth } from "@/hooks/use-auth"

export function AuthGate({ children }: { children: ReactNode }) {
  const { loading, user } = useAuth()

  if (loading) {
    return (
      <div className="arcade-chat relative flex h-dvh items-center justify-center text-sm">
        <WaterBalloons variant="sky" />
        <p className="relative z-10">콩순이톡 불러오는 중...</p>
      </div>
    )
  }

  if (!user) return <AuthScreen />
  return children
}
