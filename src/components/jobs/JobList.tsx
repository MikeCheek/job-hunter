"use client"

import { useMemo, useState } from "react"
import { ArrowUpDown, Briefcase, Grid3X3, List, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ListPagination, ListPageSize, useListPagination } from "@/components/shared/ListPagination"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { EmptyState } from "@/components/shared/EmptyState"
import { JobCard } from "./JobCard"
import type { Job, JobAnalysis } from "@prisma/client"

const SORT_OPTIONS = { date: "Date", score: "Match Score", company: "Company" }
const JOB_PAGE_SIZES = [12, 24, 48, 96]
type SortOption = keyof typeof SORT_OPTIONS

interface JobListProps {
  jobs: (Job & { analysis?: JobAnalysis | null })[]
  isLoading?: boolean
  controls?: React.ReactNode
  filterKey: string
}

export function JobList({ jobs, isLoading, controls, filterKey }: JobListProps) {
  const [sortBy, setSortBy] = useState<SortOption>("date")
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")

  const [search, setSearch] = useState("")
  const query = search.trim().toLowerCase()
  const sorted = useMemo(() => {
    const terms = query.split(/\s+/)
    const matching = query
      ? jobs.filter((job) => {
          const text = `${job.title} ${job.company} ${job.location ?? ""}`.toLowerCase()
          return terms.every((term) => text.includes(term))
        })
      : [...jobs]
    return matching.sort((a, b) => {
      switch (sortBy) {
        case "score": {
          const aScore = a.analysis?.matchScore ?? 0
          const bScore = b.analysis?.matchScore ?? 0
          return bScore - aScore
        }
        case "company":
          return a.company.localeCompare(b.company)
        case "date":
        default: {
          const aDate = new Date(a.postedDate || a.createdAt).getTime()
          const bDate = new Date(b.postedDate || b.createdAt).getTime()
          return bDate - aDate
        }
      }
    })
  }, [jobs, query, sortBy])
  const pagination = useListPagination(sorted, JSON.stringify([filterKey, query, sortBy]), 24)

  return (
    <section aria-labelledby="job-list-heading" className="@container/jobs min-w-0 flex-1 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="job-list-heading" tabIndex={-1} className="scroll-mt-20 text-xl font-semibold tracking-tight">Job listings</h2>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {isLoading ? "Loading listings..." : `${sorted.length} job${sorted.length === 1 ? "" : "s"}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {controls}
          {sorted.length > 0 && (
            <>
              <Select items={SORT_OPTIONS} value={sortBy} onValueChange={(v) => v && setSortBy(v)}>
                <SelectTrigger aria-label="Sort job listings" className="h-9">
                  <ArrowUpDown className="size-3.5" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date">Date</SelectItem>
                  <SelectItem value="score">Match Score</SelectItem>
                  <SelectItem value="company">Company</SelectItem>
                </SelectContent>
              </Select>
              <div role="group" aria-label="Job layout" className="hidden rounded-lg border p-0.5 @[34rem]/jobs:flex">
                <Button variant={viewMode === "grid" ? "secondary" : "ghost"} size="icon-sm" aria-label="Grid view" aria-pressed={viewMode === "grid"} onClick={() => setViewMode("grid")}>
                  <Grid3X3 />
                </Button>
                <Button variant={viewMode === "list" ? "secondary" : "ghost"} size="icon-sm" aria-label="List view" aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")}>
                  <List />
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {(jobs.length > 0 || search) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-0 flex-1 basis-52">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Title, company, or location"
              aria-label="Filter job listings"
              className="h-10 pl-9 pr-11"
            />
            {search && (
              <Button type="button" variant="ghost" size="icon-sm" className="absolute top-1/2 right-0 -translate-y-1/2" aria-label="Clear job search" onClick={() => setSearch("")}>
                <X />
              </Button>
            )}
          </div>
          <ListPageSize {...pagination} options={JOB_PAGE_SIZES} />
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3" aria-hidden="true">
          <div className="h-28 animate-pulse rounded-xl bg-muted" />
          <div className="h-28 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs found"
          description={query ? "Try a different title, company, or location." : "Adjust the filters, start a search, or add a listing manually."}
          actionLabel={query ? "Clear search" : undefined}
          onAction={() => setSearch("")}
        />
      ) : (
        <>
          <div className={viewMode === "grid" ? "grid gap-3 @[34rem]/jobs:grid-cols-2 @[60rem]/jobs:grid-cols-3" : "flex flex-col gap-3"}>
            {pagination.entries.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
          <ListPagination label="Job listings pagination" headingId="job-list-heading" {...pagination} />
        </>
      )}
    </section>
  )
}
