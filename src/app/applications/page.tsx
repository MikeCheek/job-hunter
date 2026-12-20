"use client"

import { useState, useEffect, useCallback, useMemo, useSyncExternalStore } from "react"
import Link from "next/link"
import { ArrowUpDown, FileText, LayoutGrid, Search, TableIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageContainer } from "@/components/layout/PageContainer"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ListPagination, ListPageSize, useListPagination } from "@/components/shared/ListPagination"
import { EmptyState } from "@/components/shared/EmptyState"
import { StatsOverview, ApplicationPipeline } from "@/components/applications/StatsOverview"
import { FilterBar, type ApplicationFilterState } from "@/components/applications/FilterBar"
import { ApplicationTable, type ApplicationSort, type ApplicationSortKey } from "@/components/applications/ApplicationTable"
import { ApplicationCard } from "@/components/applications/ApplicationCard"
import type { Application, ApplicationStatus, Job, JobAnalysis, CvVersion, CoverLetterVersion } from "@prisma/client"

type ApplicationWithRelations = Application & {
  job: Job & { analysis?: JobAnalysis | null }
  cvVersion?: CvVersion | null
  coverLetterVersion?: CoverLetterVersion | null
}

const DEFAULT_FILTERS: ApplicationFilterState = {
  statuses: [],
  search: "",
  dateFrom: "",
  dateTo: "",
  minMatchScore: "",
}

const TABLE_VIEWPORT = "(min-width: 64rem)"

function subscribeToDesktopView(callback: () => void) {
  const media = window.matchMedia(TABLE_VIEWPORT)
  media.addEventListener("change", callback)
  return () => media.removeEventListener("change", callback)
}

function isDesktopView() {
  return window.matchMedia(TABLE_VIEWPORT).matches
}

function getServerView() {
  return false
}

const SORT_OPTIONS: Record<ApplicationSortKey, string> = {
  date: "Applied date",
  title: "Job title",
  company: "Company",
  status: "Status",
  score: "Match score",
}

function defaultDirection(key: ApplicationSortKey) {
  return key === "date" || key === "score" ? "desc" : "asc"
}

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<ApplicationWithRelations[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filters, setFilters] = useState<ApplicationFilterState>(DEFAULT_FILTERS)
  const [selectedViewMode, setViewMode] = useState<"table" | "card" | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [sort, setSort] = useState<ApplicationSort>({ key: "date", direction: "desc" })
  const desktop = useSyncExternalStore(subscribeToDesktopView, isDesktopView, getServerView)
  const viewMode = selectedViewMode ?? (desktop ? "table" : "card")

  const fetchApplications = useCallback(async () => {
    try {
      setIsLoading(true)
      setLoadError(false)
      const res = await fetch("/api/applications")
      if (!res.ok) throw new Error("Failed to load applications")
      const data = await res.json()
      setApplications(data.applications || data || [])
    } catch {
      setLoadError(true)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    queueMicrotask(() => {
      fetchApplications()
    })
  }, [fetchApplications])

  async function handleStatusChange(id: string, status: string) {
    try {
      const res = await fetch(`/api/applications/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      if (res.ok) {
        setApplications((prev) =>
          prev.map((a) => (a.id === id ? { ...a, status: status as ApplicationStatus } : a))
        )
      }
    } catch {
      console.error("Failed to update status")
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/applications/${id}`, { method: "DELETE" })
      if (res.ok) {
        setApplications((prev) => prev.filter((a) => a.id !== id))
      }
    } catch {
      console.error("Failed to delete application")
    }
  }

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase()
    const { key, direction } = sort
    const matches = applications.filter((app) => {
      if (
        filters.statuses.length > 0 &&
        !filters.statuses.includes(app.status)
      )
        return false
      if (query) {
        const match =
          app.job.title.toLowerCase().includes(query) ||
          app.job.company.toLowerCase().includes(query)
        if (!match) return false
      }
      if (filters.dateFrom && new Date(app.createdAt) < new Date(filters.dateFrom))
        return false
      if (filters.dateTo && new Date(app.createdAt).toISOString().slice(0, 10) > filters.dateTo)
        return false
      if (filters.minMatchScore) {
        const score = app.job.analysis?.matchScore ?? 0
        if (score < Number(filters.minMatchScore)) return false
      }
      return true
    })

    return matches.sort((a, b) => {
      let cmp = 0
      switch (key) {
        case "title":
          cmp = a.job.title.localeCompare(b.job.title)
          break
        case "company":
          cmp = a.job.company.localeCompare(b.job.company)
          break
        case "status":
          cmp = a.status.localeCompare(b.status)
          break
        case "score":
          cmp = (a.job.analysis?.matchScore ?? 0) - (b.job.analysis?.matchScore ?? 0)
          break
        case "date":
          // The column shows the applied date; fall back to creation date.
          cmp = new Date(a.appliedDate ?? a.createdAt).getTime() - new Date(b.appliedDate ?? b.createdAt).getTime()
          break
      }
      return direction === "asc" ? cmp : -cmp
    })
  }, [applications, filters, sort])

  const pagination = useListPagination(filtered, JSON.stringify([filters, sort]))

  function toggleSort(key: ApplicationSortKey) {
    setSort((current) => ({
      key,
      direction: current.key === key ? (current.direction === "asc" ? "desc" : "asc") : defaultDirection(key),
    }))
  }

  return (
    <PageContainer
      title="Applications"
      description="Track application statuses, interviews, and follow-ups."
      actions={
        <Button variant="outline" className="h-10" render={<Link href="/jobs" />} nativeButton={false}>
          <Search /> Browse jobs
        </Button>
      }
    >
      {!isLoading && !loadError && applications.length > 0 && <StatsOverview applications={applications} />}

      <section aria-labelledby="application-list-heading" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="application-list-heading" tabIndex={-1} className="scroll-mt-20 text-xl font-semibold tracking-tight">Application tracker</h2>
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {isLoading ? "Loading applications..." : !loadError && `${filtered.length} of ${applications.length} applications`}
            </p>
          </div>
          {filtered.length > 0 && (
            <div role="group" aria-label="Application layout" className="flex gap-0.5 rounded-lg border p-0.5">
              <Button
                variant={viewMode === "table" ? "secondary" : "ghost"}
                size="icon"
                aria-label="Table view"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
              >
                <TableIcon />
              </Button>
              <Button
                variant={viewMode === "card" ? "secondary" : "ghost"}
                size="icon"
                aria-label="Card view"
                aria-pressed={viewMode === "card"}
                onClick={() => setViewMode("card")}
              >
                <LayoutGrid />
              </Button>
            </div>
          )}
        </div>

        {applications.length > 0 && <FilterBar filters={filters} onChange={setFilters} />}

        {isLoading ? (
          <div className="h-40 animate-pulse rounded-xl bg-muted" aria-hidden="true" />
        ) : loadError ? (
          <EmptyState icon={FileText} title="Couldn't load applications" description="Try loading the tracker again." actionLabel="Retry" onAction={fetchApplications} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={applications.length === 0 ? "No applications yet" : "No matching applications"}
            description={applications.length === 0 ? "Open a job listing and create an application to start tracking it here." : "Try a different search or clear the filters."}
            actionLabel={applications.length === 0 ? undefined : "Clear filters"}
            onAction={() => setFilters(DEFAULT_FILTERS)}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <ListPageSize {...pagination} />
              {viewMode === "card" && (
                <Select items={SORT_OPTIONS} value={sort.key} onValueChange={(key) => key && setSort({ key, direction: defaultDirection(key) })}>
                  <SelectTrigger aria-label="Sort applications" className="h-9">
                    <ArrowUpDown className="size-4" /> <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(SORT_OPTIONS) as ApplicationSortKey[]).map((key) => (
                      <SelectItem key={key} value={key}>{SORT_OPTIONS[key]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            {viewMode === "table" ? (
              <ApplicationTable applications={pagination.entries} sort={sort} onSort={toggleSort} onStatusChange={handleStatusChange} onDelete={handleDelete} />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {pagination.entries.map((app) => (
                  <ApplicationCard key={app.id} application={app} onStatusChange={handleStatusChange} />
                ))}
              </div>
            )}
            <ListPagination label="Applications pagination" headingId="application-list-heading" {...pagination} />
          </>
        )}
      </section>

      {!isLoading && !loadError && applications.length > 0 && <ApplicationPipeline applications={applications} />}
    </PageContainer>
  )
}
