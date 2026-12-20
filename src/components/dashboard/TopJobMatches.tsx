"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress, ProgressLabel, ProgressValue } from "@/components/ui/progress"
import { getScoreColor } from "@/lib/utils"
import { sharedFetch } from "@/lib/shared-fetch"

interface JobWithAnalysis {
  id: string
  title: string
  company: string
  analysis?: {
    matchScore: number
  } | null
}

export function TopJobMatches() {
  const [jobs, setJobs] = useState<JobWithAnalysis[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchJobs() {
      try {
        const res = await sharedFetch("/api/jobs")
        if (!res.ok) throw new Error("Failed")
        const data: JobWithAnalysis[] = await res.json()
        setJobs(
          data
            .filter((j) => j.analysis?.matchScore != null)
            .sort(
              (a, b) =>
                (b.analysis?.matchScore ?? 0) - (a.analysis?.matchScore ?? 0)
            )
            .slice(0, 5)
        )
      } catch {
        // silently fail
      } finally {
        setLoading(false)
      }
    }
    fetchJobs()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top Job Matches</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No analyzed jobs yet. Analyze some jobs to see your top matches.
          </p>
        ) : (
          <div className="space-y-4">
            {jobs.map((job) => {
              const score = job.analysis?.matchScore ?? 0
              return (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="block rounded-lg border p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {job.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {job.company}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-semibold ${getScoreColor(score)}`}
                    >
                      {Math.round(score)}%
                    </span>
                  </div>
                  <Progress value={score}>
                    <ProgressLabel className="sr-only">
                      Match score
                    </ProgressLabel>
                    <ProgressValue />
                  </Progress>
                </Link>
              )
            })}
          </div>
        )}
        {!loading && jobs.length > 0 && (
          <div className="mt-4">
            <Button variant="ghost" size="sm" render={<Link href="/jobs" />} nativeButton={false}>
              View all jobs <ArrowRight className="size-3.5" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
