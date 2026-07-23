"use client"

import { cn } from "@/lib/utils"

interface MatchScoreDisplayProps {
  score: number
  size?: "sm" | "md" | "lg"
  className?: string
}

function getScoreStrokeColor(score: number): string {
  if (score >= 80) return "#16a34a"
  if (score >= 60) return "#eab308"
  if (score >= 40) return "#f97316"
  return "#dc2626"
}

export function MatchScoreDisplay({ score, size = "md", className }: MatchScoreDisplayProps) {
  const roundedScore = Math.round(score)
  const strokeColor = getScoreStrokeColor(score)

  const dimensions = {
    sm: { size: 48, strokeWidth: 4, fontSize: "text-xs" },
    md: { size: 64, strokeWidth: 5, fontSize: "text-sm" },
    lg: { size: 80, strokeWidth: 6, fontSize: "text-base" },
  }

  const { size: svgSize, strokeWidth, fontSize } = dimensions[size]
  const radius = (svgSize - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (score / 100) * circumference

  return (
    <div className={cn("relative inline-flex items-center justify-center", className)}>
      <svg width={svgSize} height={svgSize} className="-rotate-90">
        <circle
          cx={svgSize / 2}
          cy={svgSize / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-muted/30"
        />
        <circle
          cx={svgSize / 2}
          cy={svgSize / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      <span className={cn("absolute font-semibold", fontSize)}>
        {roundedScore}%
      </span>
    </div>
  )
}
