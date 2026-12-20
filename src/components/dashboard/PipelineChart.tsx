"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts"
import { sharedFetch } from "@/lib/shared-fetch"

interface Application {
  status: string
}

interface StatusData {
  status: string
  label: string
  count: number
  color: string
}

const STATUS_ORDER = [
  { status: "SAVED", label: "Saved", color: "#6b7280" },
  { status: "REVIEWING", label: "Reviewing", color: "#3b82f6" },
  { status: "READY_TO_APPLY", label: "Ready to Apply", color: "#a855f7" },
  { status: "APPLIED", label: "Applied", color: "#6366f1" },
  { status: "INTERVIEW_SCHEDULED", label: "Interview Scheduled", color: "#06b6d4" },
  { status: "INTERVIEW_COMPLETED", label: "Interview Completed", color: "#14b8a6" },
  { status: "TECHNICAL_ASSESSMENT", label: "Technical Assessment", color: "#f59e0b" },
  { status: "OFFER_RECEIVED", label: "Offer Received", color: "#22c55e" },
  { status: "NEGOTIATING", label: "Negotiating", color: "#10b981" },
  { status: "ACCEPTED", label: "Accepted", color: "#15803d" },
  { status: "REJECTED", label: "Rejected", color: "#ef4444" },
  { status: "WITHDRAWN", label: "Withdrawn", color: "#9ca3af" },
]

function countByStatus(applications: Application[]): StatusData[] {
  const counts: Record<string, number> = {}
  applications.forEach((app) => {
    counts[app.status] = (counts[app.status] || 0) + 1
  })

  return STATUS_ORDER
    .map((s) => ({ ...s, count: counts[s.status] || 0 }))
    .filter((s) => s.count > 0)
}

export function PipelineChart() {
  const [data, setData] = useState<StatusData[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const res = await sharedFetch("/api/applications")
        if (!res.ok) throw new Error("Failed")
        const apps: Application[] = await res.json()
        setData(countByStatus(apps))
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
        <CardTitle>Application Pipeline</CardTitle>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-[300px] animate-pulse rounded-lg bg-muted" />
        ) : data.length === 0 ? (
          <p className="text-sm text-muted-foreground">No applications yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(200, data.length * 40)}>
            <BarChart data={data} layout="vertical" margin={{ left: 20 }}>
              <XAxis
                type="number"
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                tickLine={false}
                allowDecimals={false}
              />
              <YAxis
                type="category"
                dataKey="label"
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                tickLine={false}
                width={130}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                  color: "hsl(var(--card-foreground))",
                }}
              />
              <Bar dataKey="count" radius={[0, 4, 4, 0]} name="Applications">
                {data.map((entry) => (
                  <Cell key={entry.status} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  )
}
