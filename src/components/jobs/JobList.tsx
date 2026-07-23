"use client"

import { useState } from "react"
import { ArrowUpDown, Grid3X3, List } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { JobCard } from "./JobCard"
import type { Job, JobAnalysis } from "@prisma/client"

type SortOption = "date" | "score" | "company"

interface JobListProps {
  jobs: (Job & { analysis?: JobAnalysis | null })[]
  isLoading?: boolean
}

export function JobList({ jobs, isLoading }: JobListProps) {
  const [sortBy, setSortBy] = useState<SortOption>("date")
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")

  const sorted = [...jobs].sort((a, b) => {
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

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="mt-3 text-sm">Searching jobs...</p>
      </div>
    )
  }

  if (sorted.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
        <p className="text-sm">No jobs found. Try adjusting your search or filters.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{sorted.length} job{sorted.length !== 1 ? "s" : ""}</p>
        <div className="flex items-center gap-2">
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
            <SelectTrigger size="sm">
              <ArrowUpDown className="size-3" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="date">Date</SelectItem>
              <SelectItem value="score">Match Score</SelectItem>
              <SelectItem value="company">Company</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex rounded-md border">
            <Button
              variant={viewMode === "grid" ? "secondary" : "ghost"}
              size="icon-sm"
              onClick={() => setViewMode("grid")}
            >
              <Grid3X3 className="size-3.5" />
            </Button>
            <Button
              variant={viewMode === "list" ? "secondary" : "ghost"}
              size="icon-sm"
              onClick={() => setViewMode("list")}
            >
              <List className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>

      <div
        className={
          viewMode === "grid"
            ? "grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
            : "flex flex-col gap-3"
        }
      >
        {sorted.map((job) => (
          <JobCard key={job.id} job={job} />
        ))}
      </div>
    </div>
  )
}
