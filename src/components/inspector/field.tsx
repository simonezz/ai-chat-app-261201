import type { ComponentProps, ReactNode } from "react"
import { cn } from "cn"

import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

const controlClass =
  "border-[color-mix(in_srgb,#f7f6f2_35%,#102820)] bg-[#071612] text-[#f7f6f2] placeholder:text-[#f7f6f2]/75 focus-visible:border-ring"

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string
  htmlFor?: string
  hint?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-xs font-medium text-[#f7f6f2]">
        {label}
      </label>
      {children}
      {hint ? <p className="text-[11px] text-[#f7f6f2]/75">{hint}</p> : null}
    </div>
  )
}

export function InspectorInput({ className, ...props }: ComponentProps<typeof Input>) {
  return <Input className={cn(controlClass, className)} {...props} />
}

export function InspectorTextarea({
  className,
  ...props
}: ComponentProps<typeof Textarea>) {
  return (
    <Textarea
      className={cn(controlClass, "max-h-28 min-h-16 font-mono text-xs", className)}
      {...props}
    />
  )
}

export function InspectorSelect({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        "h-8 w-full rounded-lg border border-[color-mix(in_srgb,#f7f6f2_35%,#102820)] bg-[#071612] px-2.5 text-sm text-[#f7f6f2] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
        className
      )}
      {...props}
    />
  )
}
