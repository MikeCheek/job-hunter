"use client"

import { useState, useEffect } from "react"
import { Search, Loader2, Sparkles, SlidersHorizontal, ChevronDown, Bookmark, BookmarkCheck, Play, Settings2, X } from "lucide-react"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { allPlaces, PlacesInput } from "./PlacesInput"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export interface SearchParams {
  keywords: string[]
  locations: string[]
  sources: string[]
  seniorityLevel?: string
  jobType?: string
  remote?: boolean
  autoFetchDetails: boolean
  autoAnalyze: boolean
  thorough: boolean
  prompt?: string
}

interface SavedSearch {
  id: string
  name: string
  keywords: string[]
  locations: string[]
  sources: string[]
  prompt: string | null
  seniorityLevel: string | null
  jobType: string | null
  remote: boolean | null
  autoFetchDetails: boolean
  autoAnalyze: boolean
  lastRunAt: string | null
}

interface JobSearchBarProps {
  onSearch: (params: SearchParams) => void
  onRunSaved: (savedId: string) => void
  isLoading?: boolean
}

const SOURCES = [
  { id: "linkedin", label: "LinkedIn" },
  { id: "adzuna", label: "Adzuna" },
  { id: "indeed", label: "Indeed" },
  { id: "custom", label: "My Job Sources" },
] as const

const SENIORITY_LEVELS = ["Entry level", "Associate", "Mid-Senior level", "Director", "Executive"]
const JOB_TYPES = ["full-time", "part-time", "contract", "internship"]

export function JobSearchBar({ onSearch, onRunSaved, isLoading }: JobSearchBarProps) {
  const [mode, setMode] = useState<"prompt" | "manual">("prompt")
  const [selectedSources, setSelectedSources] = useState<string[]>(["linkedin"])
  const [autoFetchDetails, setAutoFetchDetails] = useState(true)
  const [autoAnalyze, setAutoAnalyze] = useState(true)

  // Manual mode state
  const [keywords, setKeywords] = useState("")
  const [places, setPlaces] = useState<string[]>([])
  const [placeDraft, setPlaceDraft] = useState("")
  const [thorough, setThorough] = useState(false)

  // Prompt mode state
  const [prompt, setPrompt] = useState("")
  const [seniorityLevel, setSeniorityLevel] = useState("")
  const [jobType, setJobType] = useState("")
  const [remote, setRemote] = useState(false)
  const [isParsing, setIsParsing] = useState(false)

  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>([])
  const [saveDialogOpen, setSaveDialogOpen] = useState(false)
  const [manageSavedOpen, setManageSavedOpen] = useState(false)
  const [saveName, setSaveName] = useState("")
  const [lastParams, setLastParams] = useState<SearchParams | null>(null)

  useEffect(() => {
    fetchSavedSearches()
    // Pre-fill from Settings → Search Preferences (default keywords and
    // locations), without overwriting anything already typed.
    fetch("/api/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        const keywords: string[] = Array.isArray(data.defaultKeywords) ? data.defaultKeywords : []
        const locations: string[] = Array.isArray(data.defaultLocations) ? data.defaultLocations : []
        if (keywords.length > 0) setKeywords((prev) => prev || keywords.join(", "))
        if (locations.length > 0) setPlaces((prev) => (prev.length > 0 ? prev : locations))
      })
      .catch(() => {})
  }, [])

  async function fetchSavedSearches() {
    try {
      const res = await fetch("/api/saved-searches")
      if (res.ok) setSavedSearches(await res.json())
    } catch {
      // Saved searches list just won't show
    }
  }

  function toggleSource(source: string) {
    setSelectedSources((prev) =>
      prev.includes(source) ? prev.filter((s) => s !== source) : [...prev, source]
    )
  }

  function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault()
    // Comma-separated: "react developer, frontend engineer" runs one search
    // per keyword (same for locations).
    const keywordList = keywords.split(",").map((k) => k.trim()).filter(Boolean)
    if (isLoading || isParsing || keywordList.length === 0) return
    const params: SearchParams = {
      keywords: keywordList,
      locations: allPlaces(places, placeDraft),
      sources: selectedSources,
      autoFetchDetails,
      autoAnalyze,
      thorough,
    }
    setLastParams(params)
    onSearch(params)
  }

  async function handlePromptSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isLoading || isParsing || !prompt.trim()) return
    const locationList = allPlaces(places, placeDraft)
    if (locationList.length === 0) {
      toast.error("Add at least one location before searching")
      return
    }
    setIsParsing(true)
    try {
      const res = await fetch("/api/jobs/search/parse-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          locations: locationList,
          seniorityLevel: seniorityLevel || undefined,
          jobType: jobType || undefined,
          remote: remote || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to parse search prompt")

      const params: SearchParams = {
        keywords: data.keywords,
        locations: data.locations,
        sources: selectedSources,
        seniorityLevel: data.seniorityLevel || undefined,
        jobType: data.jobType || undefined,
        remote: data.remote || undefined,
        autoFetchDetails,
        autoAnalyze,
        thorough,
        prompt: prompt.trim(),
      }
      setLastParams(params)
      onSearch(params)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to parse search prompt")
    } finally {
      setIsParsing(false)
    }
  }

  async function handleSaveSearch() {
    if (!lastParams || !saveName.trim()) return
    try {
      const res = await fetch("/api/saved-searches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: saveName.trim(), ...lastParams }),
      })
      if (!res.ok) throw new Error("Failed to save")
      toast.success(`Saved as "${saveName.trim()}"`)
      setSaveDialogOpen(false)
      setSaveName("")
      fetchSavedSearches()
    } catch {
      toast.error("Failed to save search")
    }
  }

  async function handleDeleteSaved(id: string) {
    try {
      const res = await fetch(`/api/saved-searches/${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed")
      setSavedSearches((prev) => prev.filter((s) => s.id !== id))
    } catch {
      toast.error("Failed to delete saved search")
    }
  }

  return (
    <Card className="border-t-2 border-t-primary/70">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-tight">Find jobs</h2>
        {savedSearches.length > 0 && (
          <div className="flex min-w-0 items-center gap-1">
            <Select
              disabled={isLoading || isParsing}
              onValueChange={(v: string | null) => {
                if (v) onRunSaved(v)
              }}
            >
              <SelectTrigger aria-label="Run a saved search" className="min-w-0 max-w-52">
                <SelectValue placeholder="Run a saved search" />
              </SelectTrigger>
              <SelectContent>
                {savedSearches.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    <Play className="size-3" /> {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Manage saved searches"
              onClick={() => setManageSavedOpen(true)}
            >
              <Settings2 className="size-4" />
            </Button>
          </div>
        )}
      </CardHeader>

      <CardContent>
        <form onSubmit={mode === "prompt" ? handlePromptSubmit : handleManualSubmit} className="space-y-4">
          <div role="group" aria-label="Search mode" className="inline-flex max-w-full gap-1 rounded-lg bg-background p-1 ring-1 ring-border">
            <Button
              type="button"
              variant={mode === "prompt" ? "secondary" : "ghost"}
              aria-pressed={mode === "prompt"}
              onClick={() => setMode("prompt")}
            >
              <Sparkles /> AI search
            </Button>
            <Button
              type="button"
              variant={mode === "manual" ? "secondary" : "ghost"}
              aria-pressed={mode === "manual"}
              onClick={() => setMode("manual")}
            >
              <Search /> Manual
            </Button>
          </div>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            {mode === "prompt" ? (
              <div className="min-w-0 space-y-2">
                <Label htmlFor="job-search-prompt">What role are you looking for?</Label>
                <Textarea
                  id="job-search-prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      e.currentTarget.form?.requestSubmit()
                    }
                  }}
                  placeholder="e.g. Senior backend engineer using Python or Go"
                  rows={2}
                  required
                  className="min-h-20"
                />
              </div>
            ) : (
              <div className="min-w-0 space-y-2">
                <Label htmlFor="job-search-keywords">Keywords</Label>
                <Input
                  id="job-search-keywords"
                  placeholder="Job title, keywords, or company"
                  value={keywords}
                  onChange={(e) => setKeywords(e.target.value)}
                  required
                  className="h-10"
                />
              </div>
            )}

            <div className="min-w-0 space-y-2">
              <Label htmlFor="job-search-places">Places <span className="font-normal text-muted-foreground">({mode === "prompt" ? "required" : "optional"})</span></Label>
              <PlacesInput
                id="job-search-places"
                places={places}
                draft={placeDraft}
                onChange={(next, draft) => {
                  setPlaces(next)
                  setPlaceDraft(draft)
                }}
              />
            </div>
          </div>

          <details className="group/search-options border-t">
            <summary className="flex w-fit list-none items-center gap-2 rounded py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal className="size-4" />
              Search options
              <ChevronDown className="size-4 group-open/search-options:rotate-180" />
            </summary>
            <div className="space-y-4 pb-2 pt-1">
              {mode === "prompt" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="job-search-level">Seniority level</Label>
                    <Select value={seniorityLevel} onValueChange={(v) => setSeniorityLevel(v || "")}>
                      <SelectTrigger id="job-search-level" className="w-full"><SelectValue placeholder="Any level" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Any level</SelectItem>
                        {SENIORITY_LEVELS.map((level) => <SelectItem key={level} value={level}>{level}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="job-search-type">Job type</Label>
                    <Select value={jobType} onValueChange={(v) => setJobType(v || "")}>
                      <SelectTrigger id="job-search-type" className="w-full"><SelectValue placeholder="Any type" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Any type</SelectItem>
                        {JOB_TYPES.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">Job sources</legend>
                <div className="flex flex-wrap gap-2">
                  {SOURCES.map((source) => (
                    <Badge
                      key={source.id}
                      render={<button type="button" />}
                      variant={selectedSources.includes(source.id) ? "default" : "outline"}
                      className="h-8 px-3 hover:border-primary pointer-coarse:h-10"
                      aria-pressed={selectedSources.includes(source.id)}
                      onClick={() => toggleSource(source.id)}
                    >
                      {source.label}
                    </Badge>
                  ))}
                </div>
              </fieldset>

              <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground [&_label]:flex [&_label]:min-h-8 [&_label]:cursor-pointer [&_label]:items-center [&_label]:gap-2 [&_input]:size-4 [&_input]:accent-primary">
                <legend className="mb-1 text-sm font-medium text-foreground">Preferences</legend>
                {mode === "prompt" && (
                  <label><input type="checkbox" checked={remote} onChange={(e) => setRemote(e.target.checked)} />Remote only</label>
                )}
                <label><input type="checkbox" checked={autoFetchDetails} onChange={(e) => setAutoFetchDetails(e.target.checked)} />Fetch full descriptions</label>
                <label><input type="checkbox" checked={autoAnalyze} onChange={(e) => setAutoAnalyze(e.target.checked)} />Analyze match automatically</label>
                <label title="Reads more results in each place and scores every job. With a local model and many places it can take hours.">
                  <input type="checkbox" checked={thorough} onChange={(e) => setThorough(e.target.checked)} />Thorough search (slow)
                </label>
              </fieldset>
            </div>
          </details>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" className="h-10 w-full sm:w-auto" disabled={isLoading || isParsing}>
              {isLoading || isParsing ? <Loader2 className="animate-spin" /> : <Search />}
              {isParsing ? "Reading search..." : isLoading ? "Search in progress" : "Search jobs"}
            </Button>
            {lastParams && (
              <Button type="button" variant="ghost" onClick={() => setSaveDialogOpen(true)}>
                <Bookmark /> Save this search
              </Button>
            )}
          </div>
        </form>
      </CardContent>

      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Save Search</DialogTitle>
          </DialogHeader>
          <Input
            aria-label="Search name"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="e.g. Remote backend roles"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveSearch} disabled={!saveName.trim()}>
              <BookmarkCheck className="size-4" /> Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={manageSavedOpen} onOpenChange={setManageSavedOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Manage Saved Searches</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5 max-h-[50vh] overflow-y-auto">
            {savedSearches.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No saved searches.</p>
            ) : (
              savedSearches.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{s.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {s.keywords.join(", ")}
                      {s.locations.length > 0 ? ` — ${s.locations.join("; ")}` : ""}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete saved search ${s.name}`}
                    onClick={() => handleDeleteSaved(s.id)}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setManageSavedOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
