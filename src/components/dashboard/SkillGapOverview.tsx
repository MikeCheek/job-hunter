"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { sharedFetch } from "@/lib/shared-fetch"

interface AnalysisJob {
  id: string
  analysis?: {
    skillGap: string[]
  } | null
}

interface SkillGapCount {
  skill: string
  count: number
}

export function SkillGapOverview() {
  const [topGaps, setTopGaps] = useState<SkillGapCount[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchSkillGaps() {
      try {
        const res = await sharedFetch("/api/jobs")
        if (!res.ok) throw new Error("Failed")
        const data: AnalysisJob[] = await res.json()

        const gapCounts: Record<string, number> = {}
        data.forEach((job) => {
          job.analysis?.skillGap?.forEach((skill) => {
            gapCounts[skill] = (gapCounts[skill] || 0) + 1
          })
        })

        const sorted = Object.entries(gapCounts)
          .map(([skill, count]) => ({ skill, count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10)

        setTopGaps(sorted)
      } catch {
        // silently fail
      } finally {
        setLoading(false)
      }
    }
    fetchSkillGaps()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Common Skill Gaps</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-6 w-20 animate-pulse rounded-full bg-muted"
              />
            ))}
          </div>
        ) : topGaps.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No skill gaps found. Analyze some jobs to see common gaps.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {topGaps.map((gap) => (
              <Badge key={gap.skill} variant="secondary">
                {gap.skill}
                {gap.count > 1 && (
                  <span className="ml-1 text-muted-foreground">
                    ×{gap.count}
                  </span>
                )}
              </Badge>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
