"use client"

import { useId } from "react"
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
const DATE_OPTIONS = { all: "All time", today: "Today", week: "This week", month: "This month" }
const SOURCE_OPTIONS = ["linkedin", "adzuna", "indeed", "manual", "custom"]

export function JobFilters({ filters, onChange }: JobFiltersProps) {
  const id = useId()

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
        <Label htmlFor={`${id}-type`}>Job Type</Label>
        <Select value={filters.jobType} onValueChange={(v) => update("jobType", v ?? "")}>
          <SelectTrigger id={`${id}-type`} className="w-full">
            <SelectValue placeholder="Any type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="">Any type</SelectItem>
            {JOB_TYPES.map((type) => (
              <SelectItem key={type} value={type}>
                {type.charAt(0).toUpperCase() + type.slice(1)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between">
        <Label htmlFor={`${id}-remote`}>Remote Only</Label>
        <Switch
          id={`${id}-remote`}
          checked={filters.remote}
          onCheckedChange={(checked) => update("remote", checked)}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-date`}>Date Posted</Label>
        <Select items={DATE_OPTIONS} value={filters.datePosted} onValueChange={(v) => v && update("datePosted", v)}>
          <SelectTrigger id={`${id}-date`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(DATE_OPTIONS).map(([value, label]) => (
              <SelectItem key={value} value={value}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-score`}>Min Match Score: {filters.minScore}%</Label>
        <input
          id={`${id}-score`}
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

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Source</legend>
        <div className="flex flex-wrap gap-2">
          {SOURCE_OPTIONS.map((source) => (
            <Badge
              key={source}
              render={<button type="button" />}
              aria-pressed={filters.sources.includes(source)}
              variant={filters.sources.includes(source) ? "default" : "outline"}
              className="h-7 px-2.5 hover:border-primary pointer-coarse:h-10"
              onClick={() => toggleSource(source)}
            >
              {source === "custom" ? "Company Sources" : source.charAt(0).toUpperCase() + source.slice(1)}
            </Badge>
          ))}
        </div>
      </fieldset>
    </div>
  )
}
