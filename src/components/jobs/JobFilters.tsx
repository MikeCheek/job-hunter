"use client"

import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"

interface JobFiltersProps {
  filters: FilterState
  onChange: (filters: FilterState) => void
}

export interface FilterState {
  jobType: string
  remote: boolean
  datePosted: string
  minScore: number
  sources: string[]
}

const JOB_TYPES = ["full-time", "part-time", "contract", "internship"]
const DATE_OPTIONS = ["today", "week", "month", "all"]
const SOURCE_OPTIONS = ["linkedin", "adzuna", "indeed", "manual", "custom"]

export function JobFilters({ filters, onChange }: JobFiltersProps) {
  function update<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    onChange({ ...filters, [key]: value })
  }

  function clearAll() {
    onChange({
      jobType: "",
      remote: false,
      datePosted: "all",
      minScore: 0,
      sources: [],
    })
  }

  function toggleSource(source: string) {
    const next = filters.sources.includes(source)
      ? filters.sources.filter((s) => s !== source)
      : [...filters.sources, source]
    update("sources", next)
  }

  const hasActiveFilters =
    filters.jobType !== "" ||
    filters.remote ||
    filters.datePosted !== "all" ||
    filters.minScore > 0 ||
    filters.sources.length > 0

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Filters</h3>
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearAll}>
            <X className="size-3" />
            Clear all
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label>Job Type</Label>
        <Select value={filters.jobType} onValueChange={(v) => v && update("jobType", v)}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Any type" />
          </SelectTrigger>
          <SelectContent>
            {JOB_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between">
        <Label>Remote Only</Label>
        <Switch
          checked={filters.remote}
          onCheckedChange={(checked) => update("remote", checked)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label>Date Posted</Label>
        <Select value={filters.datePosted} onValueChange={(v) => v && update("datePosted", v)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DATE_OPTIONS.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt === "all"
                  ? "All time"
                  : opt === "today"
                    ? "Today"
                    : opt === "week"
                      ? "This week"
                      : "This month"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-2">
        <Label>Min Match Score: {filters.minScore}%</Label>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={filters.minScore}
          onChange={(e) => update("minScore", Number(e.target.value))}
          className="w-full accent-primary"
        />
      </div>

      <Separator />

      <div className="flex flex-col gap-2">
        <Label>Source</Label>
        <div className="flex flex-wrap gap-2">
          {SOURCE_OPTIONS.map((source) => (
            <Badge
              key={source}
              variant={filters.sources.includes(source) ? "default" : "outline"}
              className="cursor-pointer select-none"
              onClick={() => toggleSource(source)}
            >
              {source === "custom" ? "Company Sources" : source.charAt(0).toUpperCase() + source.slice(1)}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  )
}
