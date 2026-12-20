"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { MapPin, Briefcase, Building2, Sparkles, Banknote, Languages, Star, EyeOff, Eye } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatSalary } from "@/lib/salary"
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
  const [hidden, setHidden] = useState(job.hidden)
  const [togglingHidden, setTogglingHidden] = useState(false)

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

  async function handleToggleHidden(e: React.MouseEvent) {
    e.stopPropagation()
    if (togglingHidden) return
    const next = !hidden
    setHidden(next) // optimistic
    setTogglingHidden(true)
    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hidden: next }),
      })
      if (!res.ok) throw new Error("Failed")
    } catch {
      setHidden(!next) // revert on failure
    } finally {
      setTogglingHidden(false)
    }
  }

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
                className="shrink-0 text-muted-foreground hover:text-amber-500 disabled:opacity-50 pointer-coarse:-m-3 pointer-coarse:p-3"
                title={starred ? "Unstar this job" : "Star this job for quick access"}
              >
                <Star className={cn("size-4", starred && "fill-amber-500 text-amber-500")} />
              </button>
              {job.jobSourceId && (
                <button
                  type="button"
                  onClick={handleToggleHidden}
                  className="shrink-0 text-muted-foreground hover:text-foreground disabled:opacity-50"
                  title={hidden ? "Unhide — show in the main jobs list" : "Hide from the main jobs list"}
                >
                  {hidden ? <EyeOff className="size-4" /> : <Eye className="size-4 text-green-600" />}
                </button>
              )}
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

          {formatSalary(job) && (
            <div className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
              <Banknote className="size-3.5 shrink-0" />
              <span>{formatSalary(job)}</span>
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
                {job.textState ? "In" : "Translated from"} {job.originalLanguage}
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
