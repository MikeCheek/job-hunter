"use client"

import { useState, useEffect, useCallback } from "react"
import { LayoutGrid, TableIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { StatsOverview } from "@/components/applications/StatsOverview"
import { FilterBar, type ApplicationFilterState } from "@/components/applications/FilterBar"
import { ApplicationTable } from "@/components/applications/ApplicationTable"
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

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<ApplicationWithRelations[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [filters, setFilters] = useState<ApplicationFilterState>(DEFAULT_FILTERS)
  const [viewMode, setViewMode] = useState<"table" | "card">("table")

  const fetchApplications = useCallback(async () => {
    try {
      setIsLoading(true)
      const params = new URLSearchParams()
      if (filters.statuses.length > 0) {
        params.set("status", filters.statuses[0])
      }
      if (filters.search) params.set("search", filters.search)
      if (filters.dateFrom) params.set("dateFrom", filters.dateFrom)
      if (filters.dateTo) params.set("dateTo", filters.dateTo)
      if (filters.minMatchScore) params.set("minMatchScore", filters.minMatchScore)

      const res = await fetch(`/api/applications?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setApplications(data.applications || data || [])
      }
    } catch {
      console.error("Failed to fetch applications")
    } finally {
      setIsLoading(false)
    }
  }, [filters])

  // The table is too wide for a phone.
  useEffect(() => {
    queueMicrotask(() => {
      if (window.matchMedia("(max-width: 767px)").matches) setViewMode("card")
    })
  }, [])

  useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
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

  function applyLocalFilters(apps: ApplicationWithRelations[]): ApplicationWithRelations[] {
    return apps.filter((app) => {
      if (
        filters.statuses.length > 0 &&
        !filters.statuses.includes(app.status)
      )
        return false
      if (filters.search) {
        const q = filters.search.toLowerCase()
        const match =
          app.job.title.toLowerCase().includes(q) ||
          app.job.company.toLowerCase().includes(q)
        if (!match) return false
      }
      if (filters.dateFrom && new Date(app.createdAt) < new Date(filters.dateFrom))
        return false
      if (filters.dateTo && new Date(app.createdAt) > new Date(filters.dateTo))
        return false
      if (filters.minMatchScore) {
        const score = app.job.analysis?.matchScore ?? 0
        if (score < Number(filters.minMatchScore)) return false
      }
      return true
    })
  }

  const filtered = applyLocalFilters(applications)

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-1 rounded-md border p-0.5">
          <Button
            variant={viewMode === "table" ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => setViewMode("table")}
          >
            <TableIcon className="size-3.5" />
          </Button>
          <Button
            variant={viewMode === "card" ? "secondary" : "ghost"}
            size="icon-sm"
            onClick={() => setViewMode("card")}
          >
            <LayoutGrid className="size-3.5" />
          </Button>
        </div>
      </div>

      <StatsOverview applications={applications} />

      <FilterBar filters={filters} onChange={setFilters} />

      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      ) : viewMode === "table" ? (
        <ApplicationTable
          applications={filtered}
          onStatusChange={handleStatusChange}
          onDelete={handleDelete}
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((app) => (
            <ApplicationCard
              key={app.id}
              application={app}
              onStatusChange={handleStatusChange}
            />
          ))}
          {filtered.length === 0 && (
            <p className="col-span-full py-16 text-center text-sm text-muted-foreground">
              No applications found.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
