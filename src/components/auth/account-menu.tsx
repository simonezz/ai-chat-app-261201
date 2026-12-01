"use client"

import { LogOut } from "lucide-react"

import { Button } from "@/components/ui/button"
import { signOut } from "@/lib/supabase/session"
import { cn } from "cn"

export function AccountMenu({ email, className }: { email: string; className?: string }) {
  return (
    <>
      <span className={cn("hidden max-w-36 truncate text-xs sm:inline", className)} title={email}>
        {email}
      </span>
      <Button type="button" variant="ghost" size="sm" onClick={() => void signOut()} className={className}>
        <LogOut />
        <span className="hidden md:inline">로그아웃</span>
      </Button>
    </>
  )
}
