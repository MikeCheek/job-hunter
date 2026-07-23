"use client"

import { Briefcase, Send, MessageSquare, Award, CheckCircle2, TrendingUp } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import type { Application, Job } from "@prisma/client"

type ApplicationWithJob = Application & { job: Job }

interface StatsOverviewProps {
  applications: ApplicationWithJob[]
}

const PIPELINE_STATUSES = [
  { status: "SAVED", label: "Saved", icon: Briefcase },
  { status: "REVIEWING", label: "Reviewing", icon: MessageSquare },
  { status: "APPLIED", label: "Applied", icon: Send },
  { status: "INTERVIEW_SCHEDULED", label: "Interview", icon: Award },
  { status: "INTERVIEW_COMPLETED", label: "Interview Done", icon: CheckCircle2 },
  { status: "OFFER_RECEIVED", label: "Offer", icon: TrendingUp },
  { status: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
]

export function StatsOverview({ applications }: StatsOverviewProps) {
  const total = applications.length
  const now = new Date()
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
  const thisWeek = applications.filter(
    (a) => new Date(a.createdAt) >= weekAgo
  ).length
  const interviewCount = applications.filter(
    (a) =>
      a.status === "INTERVIEW_SCHEDULED" ||
      a.status === "INTERVIEW_COMPLETED" ||
      a.status === "TECHNICAL_ASSESSMENT"
  ).length
  const offerCount = applications.filter(
    (a) =>
      a.status === "OFFER_RECEIVED" ||
      a.status === "NEGOTIATING" ||
      a.status === "ACCEPTED"
  ).length
  const rejectedCount = applications.filter((a) => a.status === "REJECTED").length
  const acceptanceRate =
    total > 0
      ? Math.round(
          ((offerCount + applications.filter((a) => a.status === "ACCEPTED").length) /
            (total || 1)) *
            100
        )
      : 0

  const statusCounts = PIPELINE_STATUSES.map((s) => ({
    ...s,
    count: applications.filter((a) => a.status === s.status).length,
  }))

  const maxCount = Math.max(...statusCounts.map((s) => s.count), 1)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="flex flex-col gap-1 pt-4">
            <p className="text-xs text-muted-foreground">Total Applications</p>
            <p className="text-2xl font-semibold">{total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1 pt-4">
            <p className="text-xs text-muted-foreground">This Week</p>
            <p className="text-2xl font-semibold">{thisWeek}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1 pt-4">
            <p className="text-xs text-muted-foreground">In Interviews</p>
            <p className="text-2xl font-semibold">{interviewCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1 pt-4">
            <p className="text-xs text-muted-foreground">Acceptance Rate</p>
            <p className="text-2xl font-semibold">{acceptanceRate}%</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pipeline</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-2">
            {statusCounts.map((s) => (
              <div key={s.status} className="flex items-center gap-3">
                <div className="flex items-center gap-2 w-32 shrink-0">
                  <s.icon className="size-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground truncate">{s.label}</span>
                </div>
                <div className="flex-1 h-4 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${(s.count / maxCount) * 100}%` }}
                  />
                </div>
                <span className="text-xs font-medium w-6 text-right">{s.count}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
