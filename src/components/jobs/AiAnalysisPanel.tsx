"use client"

import {
  Sparkles,
  CheckCircle2,
  XCircle,
  TrendingUp,
  DollarSign,
  Loader2,
} from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { cn, getScoreColor, getScoreBg } from "@/lib/utils"
import type { JobAnalysis } from "@prisma/client"

interface AiAnalysisPanelProps {
  analysis: JobAnalysis | null | undefined
  jobId: string
  onAnalyze?: (jobId: string) => void
  isAnalyzing?: boolean
}

function getRecommendationBadge(rec: string) {
  const lower = rec.toLowerCase()
  if (lower.includes("strong")) return "bg-green-100 text-green-800"
  if (lower.includes("good")) return "bg-blue-100 text-blue-800"
  if (lower.includes("fair") || lower.includes("moderate")) return "bg-yellow-100 text-yellow-800"
  return "bg-gray-100 text-gray-800"
}

export function AiAnalysisPanel({ analysis, jobId, onAnalyze, isAnalyzing }: AiAnalysisPanelProps) {
  if (isAnalyzing) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12">
          <Loader2 className="size-8 animate-spin text-primary" />
          <p className="mt-3 text-sm text-muted-foreground">Analyzing job match...</p>
        </CardContent>
      </Card>
    )
  }

  if (!analysis) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12">
          <Sparkles className="size-8 text-muted-foreground" />
          <p className="mt-3 text-sm text-muted-foreground">
            No analysis yet for this job.
          </p>
          {onAnalyze && (
            <Button className="mt-4" onClick={() => onAnalyze(jobId)}>
              <Sparkles className="size-4" />
              Analyze Job Match
            </Button>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg font-semibold">Match analysis</h2>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex min-w-0 items-center gap-4">
          <div
            className={cn(
              "flex size-16 shrink-0 items-center justify-center rounded-full text-xl font-bold",
              getScoreBg(analysis.matchScore),
              getScoreColor(analysis.matchScore)
            )}
          >
            {Math.round(analysis.matchScore)}%
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <Badge className={cn("h-auto max-w-full whitespace-normal text-left", getRecommendationBadge(analysis.recommendation))}>
              {analysis.recommendation}
            </Badge>
            {analysis.salaryEstimate && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <DollarSign className="size-3.5" />
                {analysis.salaryEstimate}
              </div>
            )}
          </div>
        </div>

        <Separator />

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-medium text-green-700">Skill Match</h4>
            <div className="flex flex-wrap gap-1.5">
              {analysis.skillMatch.length === 0 ? (
                <p className="text-xs text-muted-foreground">No matching skills</p>
              ) : (
                analysis.skillMatch.map((skill) => (
                  <Badge key={skill} className="bg-green-100 text-green-800">
                    {skill}
                  </Badge>
                ))
              )}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-medium text-orange-700">Skill Gap</h4>
            <div className="flex flex-wrap gap-1.5">
              {analysis.skillGap.length === 0 ? (
                <p className="text-xs text-muted-foreground">No gaps identified</p>
              ) : (
                analysis.skillGap.map((skill) => (
                  <Badge key={skill} className="bg-orange-100 text-orange-800">
                    {skill}
                  </Badge>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center gap-2 text-sm">
            {analysis.experienceMatch ? (
              <CheckCircle2 className="size-4 text-green-600" />
            ) : (
              <XCircle className="size-4 text-red-600" />
            )}
            Experience Match
          </div>
          <div className="flex items-center gap-2 text-sm">
            {analysis.educationMatch ? (
              <CheckCircle2 className="size-4 text-green-600" />
            ) : (
              <XCircle className="size-4 text-red-600" />
            )}
            Education Match
          </div>
        </div>

        <Separator />

        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-medium">Summary</h4>
          <p className="text-sm text-muted-foreground leading-relaxed">{analysis.summary}</p>
        </div>

        {analysis.suggestedCvFocus.length > 0 && (
          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-medium">Suggested CV Focus</h4>
            <ul className="flex flex-col gap-1">
              {analysis.suggestedCvFocus.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                  <TrendingUp className="size-3.5 mt-0.5 shrink-0 text-primary" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
