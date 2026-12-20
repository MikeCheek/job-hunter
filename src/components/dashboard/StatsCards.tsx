"use client"

import { useEffect, useState } from "react"
import { FileText, Calendar, Trophy, Target } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { sharedFetch } from "@/lib/shared-fetch"

interface ApplicationData {
  id: string
  status: string
  job: {
    analysis?: {
      matchScore: number
    } | null
  }
}

interface Stats {
  total: number
  interviews: number
  offers: number
  avgMatchScore: number
}

export function StatsCards() {
  const [stats, setStats] = useState<Stats>({
    total: 0,
    interviews: 0,
    offers: 0,
    avgMatchScore: 0,
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await sharedFetch("/api/applications")
        if (!res.ok) throw new Error("Failed to fetch")
        const data: ApplicationData[] = await res.json()

        const total = data.length
        const interviews = data.filter(
          (a) =>
            a.status === "INTERVIEW_SCHEDULED" ||
            a.status === "INTERVIEW_COMPLETED"
        ).length
        const offers = data.filter(
          (a) => a.status === "OFFER_RECEIVED" || a.status === "ACCEPTED"
        ).length

        const analyzed = data.filter((a) => a.job?.analysis?.matchScore != null)
        const avgMatchScore =
          analyzed.length > 0
            ? Math.round(
                analyzed.reduce(
                  (sum, a) => sum + (a.job.analysis!.matchScore ?? 0),
                  0
                ) / analyzed.length
              )
            : 0

        setStats({ total, interviews, offers, avgMatchScore })
      } catch {
        // silently fail, stats stay at 0
      } finally {
        setLoading(false)
      }
    }
    fetchStats()
  }, [])

  const cards = [
    {
      label: "Total Applications",
      value: stats.total,
      icon: FileText,
      color: "text-blue-600",
      bg: "bg-blue-100",
    },
    {
      label: "Interviews",
      value: stats.interviews,
      icon: Calendar,
      color: "text-cyan-600",
      bg: "bg-cyan-100",
    },
    {
      label: "Offers",
      value: stats.offers,
      icon: Trophy,
      color: "text-green-600",
      bg: "bg-green-100",
    },
    {
      label: "Avg Match Score",
      value: `${stats.avgMatchScore}%`,
      icon: Target,
      color: "text-purple-600",
      bg: "bg-purple-100",
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardContent className="flex items-center gap-4">
            <div className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${card.bg}`}>
              <card.icon className={`size-5 ${card.color}`} />
            </div>
            <div>
              <p className="text-2xl font-semibold leading-none">
                {loading ? "-" : card.value}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{card.label}</p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
