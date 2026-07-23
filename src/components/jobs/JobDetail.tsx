"use client"

import { useState } from "react"
import {
  MapPin,
  Building2,
  Briefcase,
  Globe,
  ExternalLink,
  Calendar,
  DollarSign,
  ArrowLeft,
  Send,
  FileText,
  Sparkles,
  Wifi,
  Languages,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { formatDateShort, formatRelativeTime, truncate } from "@/lib/utils"
import { AiAnalysisPanel } from "./AiAnalysisPanel"
import { AddCompanyFromJob } from "@/components/companies/AddCompanyFromJob"
import type { Job, JobAnalysis } from "@prisma/client"

interface JobDetailProps {
  job: Job & { analysis?: JobAnalysis | null }
  onAnalyze?: (jobId: string) => void
  isAnalyzing?: boolean
  onApply?: (jobId: string) => void
  onSaveCv?: (jobId: string) => void
  onGenerateCoverLetter?: (jobId: string) => void
}

export function JobDetail({
  job,
  onAnalyze,
  isAnalyzing,
  onApply,
  onSaveCv,
  onGenerateCoverLetter,
}: JobDetailProps) {
  const router = useRouter()
  const [showOriginal, setShowOriginal] = useState(false)

  function getSourceColor(source: string) {
    switch (source.toLowerCase()) {
      case "linkedin":
        return "bg-blue-100 text-blue-800"
      case "indeed":
        return "bg-purple-100 text-purple-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Button variant="ghost" size="sm" onClick={() => router.push("/jobs")} className="w-fit">
        <ArrowLeft className="size-4" />
        Back to Jobs
      </Button>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold">{job.title}</h1>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Building2 className="size-4" />
              <span>{job.company}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {job.location && (
              <div className="flex items-center gap-1">
                <MapPin className="size-3.5" />
                {job.location}
              </div>
            )}
            {job.remote && (
              <div className="flex items-center gap-1">
                <Wifi className="size-3.5" />
                Remote
              </div>
            )}
            {job.jobType && (
              <Badge variant="secondary">
                <Briefcase className="size-3" />
                {job.jobType}
              </Badge>
            )}
            {job.seniorityLevel && (
              <Badge variant="outline">{job.seniorityLevel}</Badge>
            )}
            <Badge className={getSourceColor(job.source)}>{job.source}</Badge>
            {job.postedDate && (
              <div className="flex items-center gap-1">
                <Calendar className="size-3.5" />
                {formatRelativeTime(job.postedDate)}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {job.salaryMin && job.salaryMax && (
              <div className="flex items-center gap-1 text-sm">
                <DollarSign className="size-3.5" />
                {job.salaryMin.toLocaleString()} - {job.salaryMax.toLocaleString()} {job.currency || "USD"}
              </div>
            )}
            {job.sourceUrl && (
              <a
                href={job.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-sm text-primary hover:underline"
              >
                <ExternalLink className="size-3.5" />
                View Original
              </a>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Description</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {job.originalLanguage && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-500">
                <Languages className="size-3.5 shrink-0" />
                Originally posted in {job.originalLanguage} — showing{" "}
                {showOriginal ? "the original" : "an English translation"}
              </span>
              {job.originalDescription && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 text-xs"
                  onClick={() => setShowOriginal((prev) => !prev)}
                >
                  {showOriginal ? "Show translation" : "Show original"}
                </Button>
              )}
            </div>
          )}
          <div className="prose prose-sm max-w-none text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
            {showOriginal && job.originalDescription ? job.originalDescription : job.description}
          </div>
        </CardContent>
      </Card>

      {job.requirements.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Requirements</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1.5">
              {job.requirements.map((req, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  {req}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {job.responsibilities.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Responsibilities</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-1.5">
              {job.responsibilities.map((resp, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
                  {resp}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <AiAnalysisPanel
        analysis={job.analysis}
        jobId={job.id}
        onAnalyze={onAnalyze}
        isAnalyzing={isAnalyzing}
      />

      <div className="flex flex-wrap gap-2">
        {onApply && (
          <Button onClick={() => onApply(job.id)}>
            <Send className="size-4" />
            Apply
          </Button>
        )}
        {onSaveCv && (
          <Button variant="outline" onClick={() => onSaveCv(job.id)}>
            <FileText className="size-4" />
            Build CV for this job
          </Button>
        )}
        {onGenerateCoverLetter && (
          <Button variant="outline" onClick={() => onGenerateCoverLetter(job.id)}>
            <Sparkles className="size-4" />
            Generate Cover Letter
          </Button>
        )}
        <AddCompanyFromJob companyName={job.company} />
      </div>
    </div>
  )
}
