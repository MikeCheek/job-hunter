"use client"

import { useState } from "react"
import Link from "next/link"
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
  const href = `/jobs/${job.id}`
  const analysis = job.analysis
  const [starred, setStarred] = useState(job.starred)
  const [togglingStar, setTogglingStar] = useState(false)
  const [hidden, setHidden] = useState(job.hidden)
  const [togglingHidden, setTogglingHidden] = useState(false)

  async function handleToggleStar() {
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

  async function handleToggleHidden() {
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
    <Card className="relative min-w-0 transition-colors hover:bg-accent/50 focus-within:ring-ring">
      <CardContent className="min-w-0">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 className="min-w-0 wrap-break-word text-base font-semibold leading-snug">
              <Link href={href} prefetch={false} className="after:absolute after:inset-0 hover:underline">
                {job.title}
              </Link>
            </h3>
            <div className="-mt-1 -mr-1 flex shrink-0 items-center [&_button]:relative [&_button]:z-10">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleToggleStar}
                disabled={togglingStar}
                aria-label={starred ? "Unstar job" : "Star job"}
                aria-pressed={starred}
                className="text-muted-foreground hover:text-amber-300"
              >
                <Star className={cn("size-4", starred && "fill-amber-400 text-amber-400")} />
              </Button>
              {job.jobSourceId && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleToggleHidden}
                  disabled={togglingHidden}
                  aria-label={hidden ? "Show in the main jobs list" : "Hide from the main jobs list"}
                  className="text-muted-foreground"
                >
                  {hidden ? <EyeOff /> : <Eye />}
                </Button>
              )}
            </div>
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
              <Badge variant="outline" className="text-xs text-green-700 dark:text-green-300">
                {analysis.skillMatch.length} skills match
              </Badge>
            )}
            {analysis && analysis.skillGap.length > 0 && (
              <Badge variant="outline" className="text-xs text-orange-700 dark:text-orange-300">
                {analysis.skillGap.length} gaps
              </Badge>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
            <p className="text-xs text-muted-foreground">{formatRelativeTime(job.postedDate || job.createdAt)}</p>
            {analysis ? (
              <span className={cn("rounded-md px-2 py-1 text-xs font-semibold tabular-nums", getScoreBg(analysis.matchScore), getScoreColor(analysis.matchScore))}>
                {Math.round(analysis.matchScore)}% match
              </span>
            ) : (
              <Button variant="outline" size="sm" className="relative z-10" render={<Link href={href} prefetch={false} />} nativeButton={false}>
                <Sparkles /> Analyze
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
