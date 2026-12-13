import { cn } from "@/lib/utils"

export function FibupLogo({
  size = "md",
  showWordmark = true,
  className,
}: {
  size?: "sm" | "md"
  showWordmark?: boolean
  className?: string
}) {
  const iconSize = size === "sm" ? "size-7" : "size-8"
  const textSize = size === "sm" ? "text-base" : "text-lg"

  return (
    <span
      className={cn("inline-flex items-center gap-2 select-none", className)}
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSize, "shrink-0")}
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="10" fill="var(--primary)" />
        <path
          d="M20.25 7.5L11.25 19.5H18L15.75 28.5L24.75 16.5H18L20.25 7.5Z"
          fill="var(--primary-foreground)"
          stroke="var(--primary-foreground)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span
          className={cn(
            "font-semibold tracking-tight text-foreground",
            textSize
          )}
        >
          Fibup
        </span>
      )}
    </span>
  )
}
