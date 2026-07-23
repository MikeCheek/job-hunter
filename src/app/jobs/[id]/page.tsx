"use client"

import { useState, useEffect, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import { toast } from "sonner"
import { JobDetail } from "@/components/jobs/JobDetail"
import type { Job, JobAnalysis } from "@prisma/client"

type JobWithAnalysis = Job & { analysis?: JobAnalysis | null }

export default function JobDetailPage() {
  const params = useParams()
  const router = useRouter()
  const jobId = params.id as string
  const [job, setJob] = useState<JobWithAnalysis | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isAnalyzing, setIsAnalyzing] = useState(false)

  const fetchJob = useCallback(async () => {
    try {
      setIsLoading(true)
      const res = await fetch(`/api/jobs/${jobId}`)
      if (res.ok) {
        const data = await res.json()
        setJob(data)
      }
    } catch {
      // silently fail
    } finally {
      setIsLoading(false)
    }
  }, [jobId])

  useEffect(() => {
    fetchJob()
  }, [fetchJob])

  async function handleAnalyze(id: string) {
    try {
      setIsAnalyzing(true)
      const res = await fetch(`/api/jobs/${id}/analyze`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success("Job analysis complete")
      } else {
        toast.error(data.error || "Failed to analyze job")
      }
      // Enrichment persists description updates to the DB regardless of
      // whether the AI analysis itself succeeds — refetch so local state
      // reflects that either way, not just merge the analysis result.
      await fetchJob()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to analyze job")
    } finally {
      setIsAnalyzing(false)
    }
  }

  async function handleApply(id: string) {
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: id, status: "SAVED" }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success("Application saved")
      } else {
        toast.error(data.error || "Failed to save application")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save application")
    }
  }

  function handleSaveCv(id: string) {
    router.push(`/cv?jobId=${id}`)
  }

  function handleGenerateCoverLetter(id: string) {
    router.push(`/cover-letter?jobId=${id}`)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-16">
        <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!job) {
    return (
      <div className="flex items-center justify-center p-16 text-muted-foreground">
        Job not found.
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <JobDetail
        job={job}
        onAnalyze={handleAnalyze}
        isAnalyzing={isAnalyzing}
        onApply={handleApply}
        onSaveCv={handleSaveCv}
        onGenerateCoverLetter={handleGenerateCoverLetter}
      />
    </div>
  )
}
