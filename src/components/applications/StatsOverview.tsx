"use client"

import { Briefcase, Send, MessageSquare, Award, CheckCircle2, TrendingUp, ChevronDown } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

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
  const acceptanceRate = total > 0
    ? Math.round((applications.filter((a) => a.status === "ACCEPTED").length / total) * 100)
    : 0

  const metrics = [
    { label: "Total applications", value: total },
    { label: "This week", value: thisWeek },
    { label: "In interviews", value: interviewCount },
    { label: "Acceptance rate", value: `${acceptanceRate}%` },
  ]

  return (
    <dl aria-label="Application overview" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {metrics.map((metric) => (
        <Card key={metric.label} className="grid gap-1 px-3 sm:px-4">
          <dt className="row-start-2 text-sm text-muted-foreground">{metric.label}</dt>
          <dd className="row-start-1 text-2xl font-semibold tabular-nums">{metric.value}</dd>
        </Card>
      ))}
    </dl>
  )
}

export function ApplicationPipeline({ applications }: StatsOverviewProps) {
  const statusCounts = PIPELINE_STATUSES.map((s) => ({
    ...s,
    count: applications.filter((a) => a.status === s.status).length,
  }))

  const maxCount = Math.max(...statusCounts.map((s) => s.count), 1)

  return (
    <details className="group/pipeline rounded-xl border bg-card">
      <summary className="flex min-h-12 list-none items-center justify-between gap-2 rounded-xl px-4 font-semibold focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        Pipeline breakdown
        <ChevronDown className="size-4 text-muted-foreground group-open/pipeline:rotate-180" />
      </summary>
      <CardContent className="border-t py-4">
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
    </details>
  )
}
