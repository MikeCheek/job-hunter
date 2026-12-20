"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { useParams, useRouter } from "next/navigation"
import { toast } from "@/lib/toast"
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
  const [isTracking, setIsTracking] = useState(false)
  const [textProgress, setTextProgress] = useState<{ working: boolean; problem?: string }>({ working: false })
  const textStarted = useRef(false)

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
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      fetchJob()
    })
  }, [fetchJob])

  // Searches leave ads in other languages as they are: the translation is made
  // for the ones that are opened.
  const finishText = useCallback(async () => {
    setTextProgress({ working: true })
    try {
      const res = await fetch(`/api/jobs/${jobId}/enrich`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "It didn't work this time.")
      setJob((prev) => prev && { ...prev, ...data })
      setTextProgress({ working: false })
    } catch (err) {
      setTextProgress({ working: false, problem: err instanceof Error ? err.message : "It didn't work this time." })
    }
  }, [jobId])

  const textUnfinished = job?.textState === "original" || job?.textState === "raw"
  useEffect(() => {
    if (!textUnfinished || textStarted.current) return
    textStarted.current = true
    queueMicrotask(finishText)
  }, [textUnfinished, finishText])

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
    setIsTracking(true)
    try {
      const res = await fetch("/api/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: id, status: "SAVED" }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        toast.success("Application saved")
        if (data.id) router.push(`/applications/${data.id}`)
      } else if (res.status === 409 && data.existingId) {
        toast.info("You already have an application for this job — opening it")
        router.push(`/applications/${data.existingId}`)
      } else {
        toast.error(data.error || "Failed to save application")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save application")
    } finally {
      setIsTracking(false)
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
    <div className="mx-auto w-full max-w-[90rem] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
      <JobDetail
        job={job}
        onAnalyze={handleAnalyze}
        isAnalyzing={isAnalyzing}
        textProgress={textProgress}
        onFinishText={finishText}
        onApply={handleApply}
        isTracking={isTracking}
        onSaveCv={handleSaveCv}
        onGenerateCoverLetter={handleGenerateCoverLetter}
      />
    </div>
  )
}
