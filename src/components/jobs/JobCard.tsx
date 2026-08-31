"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { MapPin, Briefcase, Building2, Sparkles, DollarSign, Languages, Star } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn, formatRelativeTime, getScoreColor, getScoreBg } from "@/lib/utils"
import type { Job, JobAnalysis } from "@prisma/client"

interface JobCardProps {
  job: Job & { analysis?: JobAnalysis | null }
}

export function JobCard({ job }: JobCardProps) {
  const router = useRouter()
  const analysis = job.analysis
  const [starred, setStarred] = useState(job.starred)
  const [togglingStar, setTogglingStar] = useState(false)

  async function handleToggleStar(e: React.MouseEvent) {
    e.stopPropagation()
    if (togglingStar) return
    const next = !starred
    setStarred(next) // optimistic
    setTogglingStar(true)
    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ starred: next }),
      })
      if (!res.ok) throw new Error("Failed")
    } catch {
      setStarred(!next) // revert on failure
    } finally {
      setTogglingStar(false)
    }
  }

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
    <Card
      className="cursor-pointer transition-shadow hover:shadow-md"
      onClick={() => router.push(`/jobs/${job.id}`)}
    >
      <CardContent className="flex gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={handleToggleStar}
                className="shrink-0 text-muted-foreground hover:text-amber-500 disabled:opacity-50"
                title={starred ? "Unstar this job" : "Star this job for quick access"}
              >
                <Star className={cn("size-4", starred && "fill-amber-500 text-amber-500")} />
              </button>
              <h3 className="font-medium leading-snug truncate">{job.title}</h3>
            </div>
            {analysis ? (
              <div
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  getScoreBg(analysis.matchScore),
                  getScoreColor(analysis.matchScore)
                )}
              >
                {Math.round(analysis.matchScore)}%
              </div>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={(e) => {
                  e.stopPropagation()
                  router.push(`/jobs/${job.id}`)
                }}
              >
                <Sparkles className="size-3" />
                Analyze
              </Button>
            )}
          </div>

          <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <Building2 className="size-3.5 shrink-0" />
            <span className="truncate">{job.company}</span>
          </div>

          {job.location && (
            <div className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{job.location}</span>
            </div>
          )}

          {job.salaryMin && job.salaryMax && (
            <div className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
              <DollarSign className="size-3.5 shrink-0" />
              <span>
                {job.salaryMin.toLocaleString()} - {job.salaryMax.toLocaleString()} {job.currency || "USD"}
              </span>
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {job.jobType && (
              <Badge variant="secondary" className="text-xs">
                <Briefcase className="size-3" />
                {job.jobType}
              </Badge>
            )}
            {job.seniorityLevel && (
              <Badge variant="outline" className="text-xs">
                {job.seniorityLevel}
              </Badge>
            )}
            {job.originalLanguage && (
              <Badge variant="outline" className="text-xs gap-1 border-amber-500/40 text-amber-700 dark:text-amber-500">
                <Languages className="size-3" />
                Translated from {job.originalLanguage}
              </Badge>
            )}
            <Badge className={cn("text-xs", getSourceColor(job.source))}>
              {job.source}
            </Badge>
            {analysis && analysis.skillMatch.length > 0 && (
              <Badge variant="outline" className="text-xs text-green-700">
                {analysis.skillMatch.length} skills match
              </Badge>
            )}
            {analysis && analysis.skillGap.length > 0 && (
              <Badge variant="outline" className="text-xs text-orange-700">
                {analysis.skillGap.length} gaps
              </Badge>
            )}
          </div>

          <p className="mt-2 text-xs text-muted-foreground">
            {formatRelativeTime(job.postedDate || job.createdAt)}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
