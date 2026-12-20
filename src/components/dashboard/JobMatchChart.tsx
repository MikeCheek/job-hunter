"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts"
import { sharedFetch } from "@/lib/shared-fetch"

interface Job {
  analysis?: {
    matchScore: number
  } | null
}

interface BucketData {
  range: string
  count: number
}

const BUCKETS = [
  { range: "0-20", min: 0, max: 20, color: "#ef4444" },
  { range: "20-40", min: 20, max: 40, color: "#f97316" },
  { range: "40-60", min: 40, max: 60, color: "#eab308" },
  { range: "60-80", min: 60, max: 80, color: "#22c55e" },
  { range: "80-100", min: 80, max: 100, color: "#10b981" },
]

function groupByScore(jobs: Job[]): BucketData[] {
  return BUCKETS.map((bucket) => ({
    range: bucket.range,
    count: jobs.filter((j) => {
      const score = j.analysis?.matchScore
      return score != null && score >= bucket.min && score < bucket.max
    }).length,
  }))
}

export function JobMatchChart() {
  const [data, setData] = useState<BucketData[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const res = await sharedFetch("/api/jobs")
        if (!res.ok) throw new Error("Failed")
        const jobs: Job[] = await res.json()
        setData(groupByScore(jobs))
      } catch {
        // silently fail
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Match Score Distribution</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-[300px] animate-pulse rounded-lg bg-muted" />
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis
                dataKey="range"
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                tickLine={false}
              />
              <YAxis
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                tickLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                  color: "hsl(var(--card-foreground))",
                }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} name="Jobs">
                {data.map((entry, index) => (
                  <Cell key={entry.range} fill={BUCKETS[index].color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
