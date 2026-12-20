"use client"

import { useId, useState } from "react"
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
  const id = useId()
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

  const filterCount = [
    filters.statuses.length > 0, Boolean(filters.dateFrom), Boolean(filters.dateTo), Boolean(filters.minMatchScore),
  ].filter(Boolean).length
  const hasActive = filterCount > 0 || filters.search !== ""

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-36 flex-1">
          <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search applications"
            placeholder="Search applications..."
            value={filters.search}
            onChange={(e) => update("search", e.target.value)}
            className="h-10 pl-8"
          />
        </div>
        {hasActive && (
          <Button variant="ghost" size="sm" onClick={clearAll}>
            <X className="size-3" />
            Clear
          </Button>
        )}
        <Button variant="outline" size="sm" className="h-10" aria-expanded={open} aria-controls={`${id}-filters`} onClick={() => setOpen(!open)}>
          <SlidersHorizontal className="size-3" />
          Filters{filterCount > 0 && ` (${filterCount})`}
        </Button>
      </div>

      <div id={`${id}-filters`} hidden={!open} className="space-y-4 border-t pt-3">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Status</legend>
          <div className="flex flex-wrap gap-1">
            {STATUS_OPTIONS.map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filters.statuses.includes(status)}
                onClick={() => toggleStatus(status)}
                className={`rounded-md border px-2.5 py-1.5 text-xs transition-colors pointer-coarse:min-h-9 pointer-coarse:px-3 ${
                  filters.statuses.includes(status)
                    ? "bg-primary text-primary-foreground"
                    : "bg-transparent text-muted-foreground hover:bg-muted"
                }`}
              >
                {status.toLowerCase().replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase())}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${id}-from`}>From</Label>
            <Input id={`${id}-from`} type="date" value={filters.dateFrom} onChange={(e) => update("dateFrom", e.target.value)} />
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${id}-to`}>To</Label>
            <Input id={`${id}-to`} type="date" value={filters.dateTo} onChange={(e) => update("dateTo", e.target.value)} />
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor={`${id}-score`}>Minimum match score (%)</Label>
            <Input id={`${id}-score`} type="number" min={0} max={100} value={filters.minMatchScore} onChange={(e) => update("minMatchScore", e.target.value)} placeholder="Any score" />
          </div>
        </div>
      </div>
    </div>
  )
}
