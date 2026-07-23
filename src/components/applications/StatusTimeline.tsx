"use client"

import { cn } from "@/lib/utils"

interface StatusTimelineProps {
  statuses: { status: string; date: string | Date }[]
  currentStatus: string
}

const STATUS_ORDER = [
  "SAVED",
  "REVIEWING",
  "READY_TO_APPLY",
  "APPLIED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
  "TECHNICAL_ASSESSMENT",
  "OFFER_RECEIVED",
  "NEGOTIATING",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
]

function getStatusLabel(status: string) {
  return status.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
}

function getStatusDotColor(status: string) {
  switch (status) {
    case "ACCEPTED":
    case "OFFER_RECEIVED":
    case "NEGOTIATING":
      return "bg-green-500"
    case "REJECTED":
      return "bg-red-500"
    case "WITHDRAWN":
      return "bg-gray-400"
    case "INTERVIEW_SCHEDULED":
    case "INTERVIEW_COMPLETED":
      return "bg-cyan-500"
    case "APPLIED":
      return "bg-indigo-500"
    default:
      return "bg-blue-500"
  }
}

export function StatusTimeline({ statuses, currentStatus }: StatusTimelineProps) {
  const sorted = [...statuses].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  )

  return (
    <div className="relative flex flex-col gap-0">
      {sorted.map((entry, i) => {
        const isCurrent = entry.status === currentStatus
        const date = new Date(entry.date)
        return (
          <div key={`${entry.status}-${i}`} className="relative flex gap-3 pb-4">
            <div className="flex flex-col items-center">
              <div
                className={cn(
                  "size-3 rounded-full border-2 border-background z-10",
                  getStatusDotColor(entry.status),
                  isCurrent && "ring-2 ring-primary/30"
                )}
              />
              {i < sorted.length - 1 && (
                <div className="w-px flex-1 bg-border" />
              )}
            </div>
            <div className="flex-1 min-w-0 -mt-0.5">
              <p
                className={cn(
                  "text-sm",
                  isCurrent ? "font-medium text-foreground" : "text-muted-foreground"
                )}
              >
                {getStatusLabel(entry.status)}
              </p>
              <p className="text-xs text-muted-foreground">
                {date.toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
