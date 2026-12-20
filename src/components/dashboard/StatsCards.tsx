"use client"

import { useEffect, useState } from "react"
import { FileText, Calendar, Trophy, Target } from "lucide-react"
import { Card } from "@/components/ui/card"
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
      label: "Applications",
      value: stats.total,
      icon: FileText,
      color: "text-blue-300",
      bg: "bg-blue-400/10",
    },
    {
      label: "Interviews",
      value: stats.interviews,
      icon: Calendar,
      color: "text-cyan-300",
      bg: "bg-cyan-400/10",
    },
    {
      label: "Offers",
      value: stats.offers,
      icon: Trophy,
      color: "text-green-300",
      bg: "bg-green-400/10",
    },
    {
      label: "Avg. match score",
      value: `${stats.avgMatchScore}%`,
      icon: Target,
      color: "text-purple-300",
      bg: "bg-purple-400/10",
    },
  ]

  return (
    <dl aria-label="Application overview" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.label} className="grid min-w-0 grid-cols-1 gap-3 px-3 sm:px-4">
          <dt className="row-start-2 text-sm leading-tight text-muted-foreground">{card.label}</dt>
          <dd className="row-start-1 flex items-center justify-between gap-1 text-2xl font-semibold leading-none tabular-nums sm:text-3xl">
            {loading ? "-" : card.value}
            <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-lg sm:size-9 ${card.bg}`}>
              <card.icon className={`size-4 ${card.color}`} />
            </span>
          </dd>
        </Card>
      ))}
    </dl>
  )
}
