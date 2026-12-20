"use client"

import { useEffect, useState } from "react"
import { Tooltip, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip"

interface UsageStatus {
  applicable: boolean
  model?: string
  requestsToday?: number
  dailyLimit?: number
  percentUsed?: number
  level?: "green" | "yellow" | "red"
  perMinuteLimit?: number
}

const LEVEL_COLORS: Record<string, string> = {
  green: "bg-green-500",
  yellow: "bg-yellow-500",
  red: "bg-red-500",
}

const POLL_INTERVAL_MS = 60000

export function OpenRouterUsageIndicator() {
  const [status, setStatus] = useState<UsageStatus | null>(null)

  useEffect(() => {
    let cancelled = false

    async function fetchStatus() {
      try {
        const res = await fetch("/api/settings/openrouter-usage")
        if (!res.ok) {
          console.warn("[OpenRouterUsageIndicator] Endpoint returned", res.status)
          return
        }
        const data: UsageStatus = await res.json()
        if (!cancelled) setStatus(data)
      } catch (err) {
        console.warn("[OpenRouterUsageIndicator] Fetch failed:", err instanceof Error ? err.message : err)
      }
    }

    fetchStatus()
    const interval = setInterval(fetchStatus, POLL_INTERVAL_MS)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  if (!status?.applicable) return null

  const color = LEVEL_COLORS[status.level ?? "green"]

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="flex items-center justify-center rounded-full p-1.5 hover:bg-accent"
            aria-label="OpenRouter free-model usage"
          />
        }
      >
        <span className={`size-2.5 rounded-full ${color}`} />
      </TooltipTrigger>
      <TooltipContent>
        <div className="text-xs space-y-0.5">
          <p className="font-medium">OpenRouter free-tier usage</p>
          <p>
            {status.requestsToday} / {status.dailyLimit} requests today
          </p>
          <p className="text-muted-foreground">
            Also capped at {status.perMinuteLimit}/minute · model: {status.model}
          </p>
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
