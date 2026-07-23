"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import { Plus, GitCompareArrows, Loader2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { JobSearchBar, type SearchParams } from "@/components/jobs/JobSearchBar"
import { JobFilters, type FilterState } from "@/components/jobs/JobFilters"
import { JobList } from "@/components/jobs/JobList"
import { ManualJobForm } from "@/components/jobs/ManualJobForm"
import type { ManualJobFormData } from "@/components/jobs/ManualJobForm"
import type { Job, JobAnalysis } from "@prisma/client"

type JobWithAnalysis = Job & { analysis?: JobAnalysis | null }

interface ResearchTask {
  id: string
  status: string
  totalJobs: number
  processedJobs: number
  error: string | null
  autoFetchDetails: boolean
  autoAnalyze: boolean
}

const DEFAULT_FILTERS: FilterState = {
  jobType: "",
  remote: false,
  datePosted: "all",
  minScore: 0,
  sources: [],
}

const POLL_INTERVAL_MS = 2000

export default function JobsPage() {
  const [jobs, setJobs] = useState<JobWithAnalysis[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [activeTask, setActiveTask] = useState<ResearchTask | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchJobs = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setIsLoading(true)
      const res = await fetch("/api/jobs")
      if (res.ok) {
        const data = await res.json()
        setJobs(data.jobs || data || [])
      }
    } catch {
      console.error("Failed to fetch jobs")
    } finally {
      if (showLoading) setIsLoading(false)
    }
  }, [])

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const pollTask = useCallback(
    (taskId: string) => {
      stopPolling()
      pollRef.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/research-tasks/${taskId}`)
          if (!res.ok) return
          const task: ResearchTask = await res.json()
          setActiveTask(task)

          if (task.status !== "running") {
            stopPolling()
            fetchJobs(false)
            if (task.status === "completed") {
              toast.success(
                task.totalJobs > 0
                  ? `Search complete — ${task.totalJobs} job${task.totalJobs === 1 ? "" : "s"} found`
                  : "No jobs found for that search"
              )
            } else if (task.status === "cancelled") {
              toast.info(`Search cancelled after processing ${task.processedJobs} of ${task.totalJobs} jobs`)
            } else if (task.status === "failed") {
              toast.error(task.error || "Search failed")
            }
            setTimeout(() => setActiveTask(null), 4000)
          } else {
            // A new job was likely just saved/enriched — refresh the list
            // so results (and progressive enrichment) show up live. Silent
            // (no loading-state toggle) since this fires every poll tick —
            // otherwise the list flickers between loading/loaded every
            // couple seconds while a search is running.
            fetchJobs(false)
          }
        } catch {
          // Keep polling — a single failed poll shouldn't stop tracking
        }
      }, POLL_INTERVAL_MS)
    },
    [fetchJobs, stopPolling]
  )

  // On mount, resume tracking any task that's still running server-side —
  // this is what makes it survive navigating away and back, since the
  // work itself runs on the server regardless of whether this page is open.
  useEffect(() => {
    async function resumeActiveTask() {
      try {
        const res = await fetch("/api/research-tasks?status=running")
        if (res.ok) {
          const tasks: ResearchTask[] = await res.json()
          if (tasks.length > 0) {
            setActiveTask(tasks[0])
            pollTask(tasks[0].id)
          }
        }
      } catch {
        // No active task to resume, that's fine
      }
    }
    fetchJobs()
    resumeActiveTask()
    return () => stopPolling()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSearch(params: SearchParams) {
    try {
      if (params.jobType || params.remote) {
        setFilters((prev) => ({
          ...prev,
          jobType: params.jobType || prev.jobType,
          remote: params.remote || prev.remote,
        }))
      }

      const res = await fetch("/api/jobs/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to start search")

      setActiveTask({
        id: data.taskId,
        status: "running",
        totalJobs: 0,
        processedJobs: 0,
        error: null,
        autoFetchDetails: params.autoFetchDetails,
        autoAnalyze: params.autoAnalyze,
      })
      pollTask(data.taskId)
      toast.info("Search started — results will appear as they're found")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start search")
    }
  }

  async function handleRunSaved(savedId: string) {
    try {
      const res = await fetch(`/api/saved-searches/${savedId}/run`, { method: "POST" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to run saved search")

      setActiveTask({
        id: data.taskId,
        status: "running",
        totalJobs: 0,
        processedJobs: 0,
        error: null,
        autoFetchDetails: true,
        autoAnalyze: true,
      })
      pollTask(data.taskId)
      toast.info("Search started")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to run saved search")
    }
  }

  async function handleCancelTask() {
    if (!activeTask) return
    try {
      await fetch(`/api/research-tasks/${activeTask.id}/cancel`, { method: "POST" })
      toast.info("Cancelling — this takes effect after the job currently in progress finishes")
    } catch {
      toast.error("Failed to cancel")
    }
  }

  async function handleManualSubmit(data: ManualJobFormData) {
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
      if (res.ok) {
        const job = await res.json()
        setJobs((prev) => [job, ...prev])
        setDialogOpen(false)
      }
    } catch {
      console.error("Failed to save job")
    }
  }

  function applyFilters(jobs: JobWithAnalysis[]): JobWithAnalysis[] {
    return jobs.filter((job) => {
      if (filters.jobType && job.jobType !== filters.jobType) return false
      if (filters.remote && !job.remote) return false
      if (filters.sources.length > 0 && !filters.sources.includes(job.source.toLowerCase()))
        return false
      if (filters.minScore > 0) {
        const score = job.analysis?.matchScore ?? 0
        if (score < filters.minScore) return false
      }
      if (filters.datePosted !== "all" && job.postedDate) {
        const now = new Date()
        const posted = new Date(job.postedDate)
        const diffDays = Math.floor((now.getTime() - posted.getTime()) / (1000 * 60 * 60 * 24))
        if (filters.datePosted === "today" && diffDays > 1) return false
        if (filters.datePosted === "week" && diffDays > 7) return false
        if (filters.datePosted === "month" && diffDays > 30) return false
      }
      return true
    })
  }

  const filteredJobs = applyFilters(jobs)

  return (
    <div className="flex flex-col gap-6 p-6">
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-2">
          <Button variant="outline" render={<Link href="/jobs/compare" />} nativeButton={false}>
            <GitCompareArrows className="size-4" />
            Compare Jobs
          </Button>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger render={<Button />}>
              <Plus className="size-4" />
              Add Manually
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Add Job Manually</DialogTitle>
              </DialogHeader>
              <ManualJobForm onSubmit={handleManualSubmit} />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <JobSearchBar onSearch={handleSearch} onRunSaved={handleRunSaved} isLoading={activeTask?.status === "running"} />

      {activeTask && (
        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
          {activeTask.status === "running" ? (
            <Loader2 className="size-3.5 animate-spin shrink-0" />
          ) : null}
          <span className="text-muted-foreground flex-1">
            {activeTask.status === "running" &&
              (activeTask.totalJobs === 0
                ? "Searching…"
                : `Fetching details${activeTask.autoAnalyze ? " and analyzing match" : ""}… ${activeTask.processedJobs}/${activeTask.totalJobs}`)}
            {activeTask.status === "completed" && "Search complete"}
            {activeTask.status === "cancelled" && "Search cancelled"}
            {activeTask.status === "failed" && (activeTask.error || "Search failed")}
          </span>
          {activeTask.status === "running" && (
            <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={handleCancelTask}>
              <X className="size-3" /> Cancel
            </Button>
          )}
        </div>
      )}

      <div className="flex gap-6">
        <aside className="hidden w-60 shrink-0 md:block">
          <div className="sticky top-6">
            <JobFilters filters={filters} onChange={setFilters} />
          </div>
        </aside>

        <main className="flex-1 min-w-0">
          <JobList jobs={filteredJobs} isLoading={isLoading} />
        </main>
      </div>
    </div>
  )
}
