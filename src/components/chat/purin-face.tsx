import { cn } from "cn"

type PurinFaceProps = {
  className?: string
}

export function PurinFace({ className }: PurinFaceProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/dog-avatar-cartoon.jpg"
      alt=""
      aria-hidden
      className={cn(
        "size-11 rounded-full object-cover object-center ring-2 ring-[var(--purin-caramel)]",
        className
      )}
    />
  )
}
