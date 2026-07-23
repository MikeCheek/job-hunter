import { cn } from "@/lib/utils"

interface LoadingSpinnerProps {
  className?: string
  size?: "sm" | "default" | "lg"
}

const sizeClasses = {
  sm: "size-4 border-2",
  default: "size-6 border-2",
  lg: "size-8 border-[3px]",
}

export function LoadingSpinner({ className, size = "default" }: LoadingSpinnerProps) {
  return (
    <div
      className={cn(
        "animate-spin rounded-full border-muted border-t-foreground",
        sizeClasses[size],
        className
      )}
    />
  )
}
