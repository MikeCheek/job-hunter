"use client"

import { useState } from "react"
import { Search, SlidersHorizontal, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"


interface FilterBarProps {
  filters: ApplicationFilterState
  onChange: (filters: ApplicationFilterState) => void
}

export interface ApplicationFilterState {
  statuses: string[]
  search: string
  dateFrom: string
  dateTo: string
  minMatchScore: string
}

const STATUS_OPTIONS = [
  "SAVED",
  "REVIEWING",
  "READY_TO_APPLY",
  "APPLIED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
  "TECHNICAL_ASSESSMENT",
  "OFFER_RECEIVED",
  "NEGOTIATING",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
]

export function FilterBar({ filters, onChange }: FilterBarProps) {
  const [open, setOpen] = useState(false)

  function update<K extends keyof ApplicationFilterState>(
    key: K,
    value: ApplicationFilterState[K]
  ) {
    onChange({ ...filters, [key]: value })
  }

  function toggleStatus(status: string) {
    const next = filters.statuses.includes(status)
      ? filters.statuses.filter((s) => s !== status)
      : [...filters.statuses, status]
    update("statuses", next)
  }

  function clearAll() {
    onChange({
      statuses: [],
      search: "",
      dateFrom: "",
      dateTo: "",
      minMatchScore: "",
    })
  }

  const hasActive =
    filters.statuses.length > 0 ||
    filters.search !== "" ||
    filters.dateFrom !== "" ||
    filters.dateTo !== "" ||
    filters.minMatchScore !== ""

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search applications..."
            value={filters.search}
            onChange={(e) => update("search", e.target.value)}
            className="pl-8"
          />
        </div>
        {hasActive && (
          <Button variant="ghost" size="sm" onClick={clearAll}>
            <X className="size-3" />
            Clear
          </Button>
        )}
        <Button variant="outline" size="sm" className="md:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal className="size-3" />
          Filters
        </Button>
      </div>

      <div className={`flex-wrap items-center gap-3 md:flex ${open ? "flex" : "hidden"}`}>
        <div className="flex flex-col gap-1">
          <Label className="text-xs">Status</Label>
          <div className="flex flex-wrap gap-1">
            {STATUS_OPTIONS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => toggleStatus(status)}
                className={`rounded-md border px-2 py-0.5 text-xs transition-colors pointer-coarse:min-h-9 pointer-coarse:px-3 ${
                  filters.statuses.includes(status)
                    ? "bg-primary text-primary-foreground"
                    : "bg-transparent text-muted-foreground hover:bg-muted"
                }`}
              >
                {status.replace(/_/g, " ")}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <Label className="text-xs">From</Label>
          <Input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => update("dateFrom", e.target.value)}
            className="w-36"
          />
        </div>

        <div className="flex flex-col gap-1">
          <Label className="text-xs">To</Label>
          <Input
            type="date"
            value={filters.dateTo}
            onChange={(e) => update("dateTo", e.target.value)}
            className="w-36"
          />
        </div>

        <div className="flex flex-col gap-1">
          <Label className="text-xs">Min Score</Label>
          <Input
            type="number"
            min={0}
            max={100}
            value={filters.minMatchScore}
            onChange={(e) => update("minMatchScore", e.target.value)}
            placeholder="0"
            className="w-20"
          />
        </div>
      </div>
    </div>
  )
}
