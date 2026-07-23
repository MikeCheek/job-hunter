import { Badge } from "@/components/ui/badge"
import { cn, getStatusColor } from "@/lib/utils"

interface StatusBadgeProps {
  status: string
  className?: string
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const label = status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())

  return (
    <Badge className={cn(getStatusColor(status), className)}>
      {label}
    </Badge>
  )
}
