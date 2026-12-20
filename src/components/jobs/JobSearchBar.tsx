"use client"

import { useState, useEffect } from "react"
import { Search, Loader2, Sparkles, SlidersHorizontal, Send, Bookmark, BookmarkCheck, Play, Trash2, X } from "lucide-react"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
    if (keywordList.length === 0) return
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
    if (!prompt.trim()) return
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
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-md border p-0.5 w-fit">
          <Button
            type="button"
            variant={mode === "prompt" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMode("prompt")}
          >
            <Sparkles className="size-3.5" />
            Describe what you want
          </Button>
          <Button
            type="button"
            variant={mode === "manual" ? "secondary" : "ghost"}
            size="sm"
            onClick={() => setMode("manual")}
          >
            <SlidersHorizontal className="size-3.5" />
            Manual
          </Button>
        </div>

        {savedSearches.length > 0 && (
          <div className="flex items-center gap-1">
            <Select
              onValueChange={(v: string | null) => {
                if (v) onRunSaved(v)
              }}
            >
              <SelectTrigger size="sm" className="w-auto">
                <SelectValue placeholder="Run a saved search..." />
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
              size="icon-sm"
              title="Manage saved searches"
              onClick={() => setManageSavedOpen(true)}
            >
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        )}
      </div>

      {mode === "prompt" ? (
        <form onSubmit={handlePromptSubmit} className="flex flex-col gap-3">
          <div className="flex items-end gap-2 rounded-3xl border bg-background px-4 py-3 shadow-sm focus-within:ring-2 focus-within:ring-ring">
            <Sparkles className="size-4 text-muted-foreground mb-1.5 shrink-0" />
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handlePromptSubmit(e)
                }
              }}
              placeholder="Describe the job you're looking for — e.g. &quot;Senior backend engineer roles, Python or Go, remote-friendly, open to fintech or healthtech&quot;"
              rows={1}
              className="flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground max-h-32"
              style={{ minHeight: "1.5rem" }}
            />
            <Button
              type="submit"
              size="icon"
              className="rounded-full shrink-0"
              disabled={isLoading || isParsing || !prompt.trim() || allPlaces(places, placeDraft).length === 0}
            >
              {isLoading || isParsing ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 px-1">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Seniority level (optional)</Label>
              <Select value={seniorityLevel} onValueChange={(v) => setSeniorityLevel(v || "")}>
                <SelectTrigger>
                  <SelectValue placeholder="Any level" />
                </SelectTrigger>
                <SelectContent>
                  {SENIORITY_LEVELS.map((level) => (
                    <SelectItem key={level} value={level}>
                      {level}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Job type (optional)</Label>
              <Select value={jobType} onValueChange={(v) => setJobType(v || "")}>
                <SelectTrigger>
                  <SelectValue placeholder="Any type" />
                </SelectTrigger>
                <SelectContent>
                  {JOB_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer px-1">
            <input
              type="checkbox"
              checked={remote}
              onChange={(e) => setRemote(e.target.checked)}
              className="size-4"
            />
            Remote only
          </label>
        </form>
      ) : (
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              placeholder="Job title, keywords, or company"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              className="flex-1"
            />
            <Button type="submit" disabled={isLoading || !keywords.trim()}>
              {isLoading ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
              Search
            </Button>
          </div>
        </form>
      )}

      <div className="space-y-1 px-1">
        <Label className="text-xs text-muted-foreground">{mode === "prompt" ? "Where (required)" : "Where"}</Label>
        <PlacesInput
          places={places}
          draft={placeDraft}
          onChange={(next, draft) => {
            setPlaces(next)
            setPlaceDraft(draft)
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Sources:</span>
            {SOURCES.map((source) => (
              <Badge
                key={source.id}
                variant={selectedSources.includes(source.id) ? "default" : "outline"}
                className="cursor-pointer select-none pointer-coarse:h-9 pointer-coarse:px-3"
                onClick={() => toggleSource(source.id)}
              >
                {source.label}
              </Badge>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-xs cursor-pointer pointer-coarse:min-h-9 pointer-coarse:text-sm">
            <input
              type="checkbox"
              checked={autoFetchDetails}
              onChange={(e) => setAutoFetchDetails(e.target.checked)}
              className="size-3.5"
            />
            Fetch full descriptions
          </label>
          <label className="flex items-center gap-1.5 text-xs cursor-pointer pointer-coarse:min-h-9 pointer-coarse:text-sm">
            <input
              type="checkbox"
              checked={autoAnalyze}
              onChange={(e) => setAutoAnalyze(e.target.checked)}
              className="size-3.5"
            />
            Analyze match automatically
          </label>
          <label
            className="flex items-center gap-1.5 text-xs cursor-pointer pointer-coarse:min-h-9 pointer-coarse:text-sm"
            title="Reads more results in each place and scores every job instead of the best 8. With a local model and many places it can take hours."
          >
            <input type="checkbox" checked={thorough} onChange={(e) => setThorough(e.target.checked)} className="size-3.5" />
            Thorough (slow)
          </label>
        </div>

        {lastParams && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 text-xs"
            onClick={() => setSaveDialogOpen(true)}
          >
            <Bookmark className="size-3" /> Save this search
          </Button>
        )}
      </div>

      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Save Search</DialogTitle>
          </DialogHeader>
          <Input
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
    </div>
  )
}
