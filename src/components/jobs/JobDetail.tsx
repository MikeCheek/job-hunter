"use client"

import { useState } from "react"
import {
  MapPin,
  Building2,
  Briefcase,
  ExternalLink,
  Calendar,
  Banknote,
  ArrowLeft,
  BookmarkPlus,
  FileText,
  Sparkles,
  Wifi,
  Languages,
  Loader2,
} from "lucide-react"
import Link from "next/link"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatSalary } from "@/lib/salary"
import { formatRelativeTime } from "@/lib/utils"
import { AiAnalysisPanel } from "./AiAnalysisPanel"
import { AddCompanyFromJob } from "@/components/companies/AddCompanyFromJob"
import type { Job, JobAnalysis } from "@prisma/client"

interface JobDetailProps {
  job: Job & { analysis?: JobAnalysis | null }
  onAnalyze?: (jobId: string) => void
  isAnalyzing?: boolean
  // Translating or cleaning up the text: under way, or why it failed.
  textProgress?: { working: boolean; problem?: string }
  onFinishText?: () => void
  onApply?: (jobId: string) => void
  isTracking?: boolean
  onSaveCv?: (jobId: string) => void
  onGenerateCoverLetter?: (jobId: string) => void
}

export function JobDetail({
  job,
  onAnalyze,
  isAnalyzing,
  textProgress,
  onFinishText,
  onApply,
  isTracking,
  onSaveCv,
  onGenerateCoverLetter,
}: JobDetailProps) {
  const [showOriginal, setShowOriginal] = useState(false)

  function getSourceColor(source: string) {
    switch (source.toLowerCase()) {
      case "linkedin":
        return "bg-blue-100 text-blue-800"
      case "indeed":
        return "bg-purple-100 text-purple-800"
      case "adzuna":
        return "bg-green-100 text-green-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <Button variant="ghost" size="sm" render={<Link href="/jobs" />} nativeButton={false} className="w-fit">
        <ArrowLeft className="size-4" />
        Back to Jobs
      </Button>

      <Card className="border-t-2 border-t-primary/70 [--card-spacing:--spacing(4)] sm:[--card-spacing:--spacing(6)]">
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="wrap-break-word text-3xl font-semibold tracking-tight sm:text-4xl">{job.title}</h1>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Building2 className="size-4 shrink-0" />
              <span className="min-w-0 wrap-break-word">{job.company}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            {job.location && (
              <div className="flex min-w-0 items-center gap-1">
                <MapPin className="size-3.5 shrink-0" />
                <span className="wrap-break-word">{job.location}</span>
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

          {formatSalary(job) && (
            <p className="flex items-center gap-2 text-sm font-medium">
              <Banknote className="size-4 shrink-0 text-muted-foreground" />
              {formatSalary(job)}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            {onApply && (
              <Button className="h-10" disabled={isTracking} onClick={() => onApply(job.id)}>
                {isTracking ? <Loader2 className="animate-spin" /> : <BookmarkPlus />}
                {isTracking ? "Saving..." : "Track application"}
              </Button>
            )}
            {job.sourceUrl && (
              <Button variant="outline" className="h-10" nativeButton={false} render={<a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" />}>
                <ExternalLink /> Open original listing
              </Button>
            )}
            <Button variant="ghost" className="h-10" nativeButton={false} render={<a href="#job-match" />}>
              <Sparkles /> {job.analysis ? `${Math.round(job.analysis.matchScore)}% match` : "Match analysis"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold">Description</h2>
            </CardHeader>
            <CardContent className="space-y-3">
              {(job.textState === "original" || job.textState === "raw") && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    {textProgress?.working ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : <Languages className="size-3.5 shrink-0" />}
                    {job.textState === "original"
                      ? `Posted in ${job.originalLanguage ?? "another language"}. ${textProgress?.working ? "Translating it to English…" : "Not translated yet."}`
                      : `This is the text of the whole page. ${textProgress?.working ? "Picking out the ad…" : ""}`}
                    {textProgress?.problem && ` ${textProgress.problem}`}
                  </span>
                  {!textProgress?.working && onFinishText && (
                    <Button variant="outline" size="sm" className="h-6 text-xs" onClick={onFinishText}>
                      {job.textState === "original" ? "Translate" : "Clean up"}
                    </Button>
                  )}
                </div>
              )}
              {job.textState === "snippet" && (
                <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {"Adzuna only gives the beginning of the ad, and the score is based on that. For all of it, open the original and press the "}
                  <Link href="/save" className="underline">Save button</Link>
                  {" there."}
                </p>
              )}
              {job.originalLanguage && !job.textState && (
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
              <div className="wrap-break-word text-sm leading-7 whitespace-pre-wrap text-foreground/90">
                {showOriginal && job.originalDescription ? job.originalDescription : job.description}
              </div>
            </CardContent>
          </Card>

          {job.requirements.length > 0 && (
            <Card>
              <CardHeader>
                <h2 className="text-lg font-semibold">Requirements</h2>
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
                <h2 className="text-lg font-semibold">Responsibilities</h2>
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
        </div>

        <aside aria-label="Job match and tools" className="min-w-0 space-y-4">
          <div id="job-match" className="scroll-mt-20" tabIndex={-1}>
            <AiAnalysisPanel
              analysis={job.analysis}
              jobId={job.id}
              onAnalyze={onAnalyze}
              isAnalyzing={isAnalyzing}
            />
          </div>

          <Card>
            <CardHeader>
              <h2 className="text-lg font-semibold">Documents and company</h2>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {onSaveCv && (
                <Button variant="outline" onClick={() => onSaveCv(job.id)}>
                  <FileText /> Build CV
                </Button>
              )}
              {onGenerateCoverLetter && (
                <Button variant="outline" onClick={() => onGenerateCoverLetter(job.id)}>
                  <Sparkles /> Generate cover letter
                </Button>
              )}
              <AddCompanyFromJob companyName={job.company} />
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  )
}
