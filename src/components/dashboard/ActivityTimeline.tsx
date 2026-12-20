"use client"

import { useEffect, useState } from "react"
import { formatRelativeTime } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Send,
  CalendarCheck,
  CheckCircle,
  XCircle,
  Bookmark,
} from "lucide-react"
import { sharedFetch } from "@/lib/shared-fetch"

interface TimelineEntry {
  id: string
  status: string
  createdAt: string
  appliedDate?: string | null
  interviewDate?: string | null
  job: {
    title: string
    company: string
  }
}

function getStatusAction(status: string) {
  switch (status) {
    case "APPLIED":
      return { label: "Applied", icon: Send, color: "text-indigo-600" }
    case "INTERVIEW_SCHEDULED":
      return {
        label: "Interview scheduled",
        icon: CalendarCheck,
        color: "text-cyan-600",
      }
    case "INTERVIEW_COMPLETED":
      return {
        label: "Interview completed",
        icon: CheckCircle,
        color: "text-teal-600",
      }
    case "OFFER_RECEIVED":
      return {
        label: "Offer received",
        icon: CheckCircle,
        color: "text-green-600",
      }
    case "ACCEPTED":
      return {
        label: "Accepted offer",
        icon: CheckCircle,
        color: "text-green-600",
      }
    case "REJECTED":
      return { label: "Rejected", icon: XCircle, color: "text-red-600" }
    case "WITHDRAWN":
      return { label: "Withdrawn", icon: XCircle, color: "text-gray-600" }
    default:
      return { label: "Updated", icon: Bookmark, color: "text-blue-600" }
  }
}

export function ActivityTimeline() {
  const [entries, setEntries] = useState<TimelineEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchTimeline() {
      try {
        const res = await sharedFetch("/api/applications")
        if (!res.ok) throw new Error("Failed")
        const data: TimelineEntry[] = await res.json()
        setEntries(
          data
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
            )
            .slice(0, 10)
        )
      } catch {
        // silently fail
      } finally {
        setLoading(false)
      }
    }
    fetchTimeline()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activity Timeline</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <div className="relative ml-3 border-l border-border pl-6">
            {entries.map((entry) => {
              const action = getStatusAction(entry.status)
              return (
                <div key={entry.id} className="relative mb-6 last:mb-0">
                  <div className="absolute -left-[31px] flex size-4 items-center justify-center rounded-full border border-border bg-background">
                    <action.icon className={`size-2.5 ${action.color}`} />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{action.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {entry.job.title} at {entry.job.company}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatRelativeTime(entry.createdAt)}
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
