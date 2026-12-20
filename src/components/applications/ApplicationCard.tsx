"use client"

import { useRouter } from "next/navigation"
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
  const router = useRouter()
  const { job } = application
  const score = job.analysis?.matchScore

  return (
    <Card
      className="cursor-pointer transition-shadow hover:shadow-md"
      onClick={() => router.push(`/applications/${application.id}`)}
    >
      <CardContent className="flex flex-col gap-3 pt-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="font-medium truncate">{job.title}</h3>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Building2 className="size-3.5" />
              {job.company}
            </div>
            {job.location && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MapPin className="size-3.5" />
                {job.location}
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

        <div className="flex items-center justify-between">
          <StatusBadge status={application.status} />
          <span className="text-xs text-muted-foreground">
            {application.appliedDate
              ? formatDateShort(application.appliedDate)
              : formatDateShort(application.createdAt)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {job.sourceUrl && (
            <a
              href={job.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs text-primary hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              <ExternalLink className="size-3" />
              Source
            </a>
          )}
        </div>

        <div
          className="flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <Select
            value={application.status}
            onValueChange={(v) => v && onStatusChange?.(application.id, v)}
          >
            <SelectTrigger size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  )
}
