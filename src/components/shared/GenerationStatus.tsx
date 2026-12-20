"use client"

import { AlertTriangle, ArrowLeft, RotateCcw, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

// What generation reports besides the document itself.
export interface GenerationReport {
  usedAi: boolean
  aiError?: string
  warnings: string[]
}

export function readReport(data: { usedAi?: boolean; aiError?: string; warnings?: string[] }): GenerationReport {
  return { usedAi: data.usedAi !== false, aiError: data.aiError, warnings: data.warnings ?? [] }
}

interface GenerationFailedProps {
  label: string
  message: string
  onRetry: () => void
  onBack: () => void
}

export function GenerationFailed({ label, message, onRetry, onBack }: GenerationFailedProps) {
  return (
    <Card>
      <CardContent className="py-12">
        <div className="mx-auto max-w-lg space-y-4 text-center" role="alert">
          <XCircle className="mx-auto h-12 w-12 text-destructive" />
          <p className="text-lg font-medium">Your {label} couldn&apos;t be generated</p>
          <p className="break-words text-muted-foreground">{message}</p>
          <div className="flex justify-center gap-2">
            <Button variant="outline" onClick={onBack}>
              <ArrowLeft className="mr-1 h-4 w-4" />
              Back
            </Button>
            <Button onClick={onRetry}>
              <RotateCcw className="mr-1 h-4 w-4" />
              Try again
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

interface GenerationNoticeProps {
  label: string
  report: GenerationReport | null
  onRetry: () => void
  isGenerating: boolean
}

export function GenerationNotice({ label, report, onRetry, isGenerating }: GenerationNoticeProps) {
  if (!report || (report.usedAi && report.warnings.length === 0)) return null
  return (
    <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm" role="status">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-500" />
      <div className="min-w-0 flex-1 space-y-2">
        {!report.usedAi && (
          <>
            <p className="font-medium">
              {`The AI wasn't available, so this ${label} isn't tailored to the job: it has your profile's own text.`}
            </p>
            {report.aiError && <p className="break-words text-muted-foreground">{report.aiError}</p>}
            <Button size="sm" variant="outline" onClick={onRetry} disabled={isGenerating}>
              <RotateCcw className={`mr-1 h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
              {isGenerating ? "Trying again…" : "Try again with AI"}
            </Button>
          </>
        )}
        {report.warnings.map((warning) => (
          <p key={warning} className="break-words">
            {warning}
          </p>
        ))}
      </div>
    </div>
  )
}
