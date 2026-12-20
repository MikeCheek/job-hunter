"use client"

import Link from "next/link"
import { Building2, MapPin, ExternalLink } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { StatusBadge } from "./StatusBadge"
import { cn, formatDateShort, getScoreColor, getScoreBg } from "@/lib/utils"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Application, Job, JobAnalysis } from "@prisma/client"

type ApplicationWithJob = Application & { job: Job & { analysis?: JobAnalysis | null } }

interface ApplicationCardProps {
  application: ApplicationWithJob
  onStatusChange?: (id: string, status: string) => void
}

export const STATUS_OPTIONS = [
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

export function ApplicationCard({ application, onStatusChange }: ApplicationCardProps) {
  const { job } = application
  const score = job.analysis?.matchScore

  return (
    <Card className="relative min-w-0 transition-colors hover:bg-accent/50 focus-within:ring-ring">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="wrap-break-word text-base font-semibold leading-snug">
              <Link href={`/applications/${application.id}`} prefetch={false} className="after:absolute after:inset-0 hover:underline">
                {job.title}
              </Link>
            </h3>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Building2 className="size-3.5 shrink-0" />
              <span className="min-w-0 wrap-break-word">{job.company}</span>
            </div>
            {job.location && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" />
                <span className="min-w-0 wrap-break-word">{job.location}</span>
              </div>
            )}
          </div>

          {score != null && (
            <div
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                getScoreBg(score),
                getScoreColor(score)
              )}
            >
              {Math.round(score)}%
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <Select
            value={application.status}
            onValueChange={(v) => v && onStatusChange?.(application.id, v)}
          >
            <SelectTrigger size="sm" aria-label="Change application status" className="relative z-10 h-9 min-w-0 max-w-full">
              <SelectValue><StatusBadge status={application.status} /></SelectValue>
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s.toLowerCase().replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            {formatDateShort(application.appliedDate ?? application.createdAt)}
          </span>
        </div>
        {job.sourceUrl && (
          <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="relative z-10 flex min-h-9 w-fit items-center gap-1 text-sm text-primary hover:underline">
            <ExternalLink className="size-3" /> Source
          </a>
        )}
      </CardContent>
    </Card>
  )
}
