"use client"

import { useState, useEffect, useCallback, useRef, Suspense } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Plus, GitCompareArrows, Loader2, X, Eye, AlertTriangle, SlidersHorizontal } from "lucide-react"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { PageContainer } from "@/components/layout/PageContainer"
import { JobSearchBar, type SearchParams } from "@/components/jobs/JobSearchBar"
import { JobFilters, type FilterState } from "@/components/jobs/JobFilters"
import { JobList } from "@/components/jobs/JobList"
import { ManualJobForm } from "@/components/jobs/ManualJobForm"
import type { ManualJobFormData } from "@/components/jobs/ManualJobForm"
import { AddJobSourceDialog } from "@/components/jobs/AddJobSourceDialog"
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
  stage?: string | null
  keywords?: string[]
  locations?: string[]
  sources?: string[]
  jobType?: string | null
  remote?: boolean | null
}

const DEFAULT_FILTERS: FilterState = {
  jobType: "",
  remote: false,
  datePosted: "all",
  minScore: 0,
  sources: [],
}

const POLL_INTERVAL_MS = 2000

function JobsPageContent() {
  const searchParams = useSearchParams()
  const jobSourceId = searchParams.get("jobSourceId")
  const [sourceInfo, setSourceInfo] = useState<{ id: string; name: string } | null>(null)
  const [jobs, setJobs] = useState<JobWithAnalysis[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [activeTask, setActiveTask] = useState<ResearchTask | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [finished, setFinished] = useState<{ id: string; totalJobs: number } | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lastProgressRef = useRef<string>("")

  const fetchJobs = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setIsLoading(true)
      if (jobSourceId) {
        const res = await fetch(`/api/job-sources/${jobSourceId}/jobs`)
        if (res.ok) {
          const data = await res.json()
          setSourceInfo(data.source)
          setJobs(data.jobs || [])
        }
        return
      }
      setSourceInfo(null)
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
  }, [jobSourceId])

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
            setProblem(task.error)
            setFinished({ id: task.id, totalJobs: task.totalJobs })
            if (task.status === "completed") {
              toast.success(
                task.totalJobs > 0
                  ? `Search complete — ${task.totalJobs} job${task.totalJobs === 1 ? "" : "s"} found`
                  : "No jobs found for that search"
              )
              if (task.error) toast.warning(task.error, { duration: 10000 })
            } else if (task.status === "cancelled") {
              toast.info(`Search cancelled after processing ${task.processedJobs} of ${task.totalJobs} jobs`)
            } else if (task.status === "failed") {
              toast.error(task.error || "Search failed")
            }
            setTimeout(() => setActiveTask(null), 4000)
          } else {
            // Refresh the list only when the task actually made progress —
            // re-downloading every job on every 2s tick gets expensive as
            // the jobs table grows. Silent (no loading-state toggle) to
            // avoid flicker.
            const progress = `${task.totalJobs}:${task.processedJobs}`
            if (progress !== lastProgressRef.current) {
              lastProgressRef.current = progress
              fetchJobs(false)
            }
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
    // Settings → Minimum Match Score is the default for the score filter.
    fetch("/api/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.minMatchScore === "number" && data.minMatchScore > 0) {
          setFilters((prev) => (prev.minScore === 0 ? { ...prev, minScore: data.minMatchScore } : prev))
        }
      })
      .catch(() => {})
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      fetchJobs()
      resumeActiveTask()
    })
    return () => stopPolling()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleSearch(params: SearchParams) {
    setProblem(null)
    setFinished(null)
    try {
      // Job type / remote / seniority are applied server-side by the search
      // itself. They are NOT copied into the list filters: freshly found jobs
      // usually have jobType/remote unknown (null) until enriched, so a
      // client-side filter would hide most of the results just found.
      if (params.sources?.includes("custom")) {
        setFilters((prev) => ({
          ...prev,
          sources: prev.sources.includes("custom") ? prev.sources : [...prev.sources, "custom"],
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
    setProblem(null)
    setFinished(null)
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
      } else {
        const error = await res.json().catch(() => ({}))
        toast.error(error.error || "Failed to save job")
      }
    } catch {
      toast.error("Failed to save job")
    }
  }

  function applyFilters(jobs: JobWithAnalysis[]): JobWithAnalysis[] {
    return jobs.filter((job) => {
      if (filters.jobType && job.jobType !== filters.jobType) return false
      if (filters.remote && !job.remote) return false
      if (job.hidden && !filters.sources.includes("custom")) return false
      if (filters.sources.length > 0 && job.source.toLowerCase() !== "custom" && !filters.sources.includes(job.source.toLowerCase())) {
        return false
      }
      // Jobs that haven't been analyzed yet have no score — they stay
      // visible rather than being treated as 0%.
      if (filters.minScore > 0 && job.analysis && job.analysis.matchScore < filters.minScore) {
        return false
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

  const filteredJobs = jobSourceId ? jobs : applyFilters(jobs)
  const hiddenCount = jobSourceId || filters.sources.includes("custom") ? 0 : jobs.filter((job) => job.hidden).length

  const filterCount = [
    Boolean(filters.jobType), filters.remote, filters.datePosted !== "all",
    filters.minScore > 0, filters.sources.length > 0,
  ].filter(Boolean).length

  return (
    <PageContainer
      title={sourceInfo?.name ?? "Jobs"}
      description={sourceInfo ? "Listings from this job source." : "Search job boards and review your listings."}
    >
      {sourceInfo && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-4 py-2 text-sm">
          <span>
            Viewing all jobs from <strong>{sourceInfo.name}</strong> — including ones hidden from
            the main list.
          </span>
          <Button variant="ghost" size="sm" render={<Link href="/jobs" />} nativeButton={false}>
            <X className="size-3.5" />
            Back to all jobs
          </Button>
        </div>
      )}
      {problem && (
        <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm" role="status">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-500" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="break-words">{problem}</p>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => setProblem(null)}>
            <X className="size-3.5" />
          </Button>
        </div>
      )}
      {finished && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-4 py-2 text-sm" role="status">
          <span>{`The search is finished: ${finished.totalJobs} job${finished.totalJobs === 1 ? "" : "s"}.`}</span>
          <Button size="sm" render={<Link href={`/searches/${finished.id}`} />} nativeButton={false}>
            See the results
          </Button>
        </div>
      )}
      <JobSearchBar onSearch={handleSearch} onRunSaved={handleRunSaved} isLoading={activeTask?.status === "running"} />

      {activeTask && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm" role="status">
          {activeTask.status === "running" ? (
            <Loader2 className="size-3.5 animate-spin shrink-0" />
          ) : null}
          <span className="text-muted-foreground flex-1">
            {activeTask.status === "running" &&
              (activeTask.stage || activeTask.totalJobs === 0
                ? activeTask.stage ?? "Searching…"
                : `Fetching details${activeTask.autoAnalyze ? " and analyzing match" : ""}… ${activeTask.processedJobs}/${activeTask.totalJobs}`)}
            {activeTask.status === "completed" && "Search complete"}
            {activeTask.status === "cancelled" && "Search cancelled"}
            {activeTask.status === "failed" && (activeTask.error || "Search failed")}
          </span>
          {activeTask.status === "running" && (
            <Link href={`/searches/${activeTask.id}`} className="text-xs underline">Results so far</Link>
          )}
          {activeTask.status === "running" && (
            <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={handleCancelTask}>
              <X className="size-3" /> Cancel
            </Button>
          )}
        </div>
      )}

      <div role="group" aria-label="Manage job listings" className="flex flex-wrap gap-2">
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger render={<Button variant="outline" />}>
            <Plus className="size-4" />
            Add Manually
          </DialogTrigger>
          <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Add Job Manually</DialogTitle>
            </DialogHeader>
            <ManualJobForm onSubmit={handleManualSubmit} />
          </DialogContent>
        </Dialog>
        <AddJobSourceDialog onAdded={() => fetchJobs(false)} />
        <Button variant="ghost" render={<Link href="/jobs/compare" />} nativeButton={false}>
          <GitCompareArrows className="size-4" />
          Compare Jobs
        </Button>
      </div>

      {hiddenCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-4 py-2 text-sm">
          <span>
            {`${hiddenCount} job${hiddenCount === 1 ? "" : "s"} hidden (from company sources you've added).`}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFilters((prev) => ({ ...prev, sources: [...prev.sources, "custom"] }))}
          >
            <Eye className="size-3.5" />
            Show hidden jobs
          </Button>
        </div>
      )}
      <div className="flex items-start gap-5">
        {!jobSourceId && (
          <aside aria-label="Job filters" className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] w-52 shrink-0 overflow-y-auto rounded-xl border bg-card p-4 xl:block">
            <JobFilters filters={filters} onChange={setFilters} />
          </aside>
        )}

        <JobList
          jobs={filteredJobs}
          filterKey={JSON.stringify([jobSourceId, jobSourceId ? null : filters])}
          isLoading={isLoading}
          controls={!jobSourceId && (
            <Sheet>
              <SheetTrigger render={<Button variant="outline" className="h-9 xl:hidden" />}>
                <SlidersHorizontal className="size-4" />
                Filters{filterCount > 0 && ` (${filterCount})`}
              </SheetTrigger>
              <SheetContent side="right" className="w-[min(22rem,90vw)] overflow-y-auto p-4 pt-[calc(3.5rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] [&_[data-slot=sheet-close]]:top-[calc(0.75rem+env(safe-area-inset-top))]">
                <SheetTitle className="sr-only">Job filters</SheetTitle>
                <JobFilters filters={filters} onChange={setFilters} />
                <SheetClose render={<Button className="mt-2" />}>{`Show ${filteredJobs.length} job${filteredJobs.length === 1 ? "" : "s"}`}</SheetClose>
              </SheetContent>
            </Sheet>
          )}
        />
      </div>
    </PageContainer>
  )
}

export default function JobsPage() {
  return (
    <Suspense fallback={null}>
      <JobsPageContent />
    </Suspense>
  )
}
