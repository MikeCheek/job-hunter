"use client"

import { X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { splitLocations } from "@/lib/locations"
import { REGION_NAMES, searchTargets } from "@/lib/search-targets"

const SUGGESTIONS = [...REGION_NAMES, "Italy", "Remote"]

interface PlacesInputProps {
  id: string
  places: string[]
  // Typed but not added yet. It counts too when the search starts.
  draft: string
  onChange: (places: string[], draft: string) => void
}

export const allPlaces = (places: string[], draft: string) => [...new Set([...places, ...splitLocations(draft)])]

export function PlacesInput({ id, places, draft, onChange }: PlacesInputProps) {
  const chosen = allPlaces(places, draft)
  const count = chosen.length > 0 ? searchTargets(chosen).length : 0

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring">
        {places.map((place) => (
          <Badge key={place} variant="secondary" className="h-auto min-h-6 max-w-full shrink gap-1 whitespace-normal pointer-coarse:min-h-9 pointer-coarse:pr-0">
            <span className="min-w-0 wrap-break-word">{place}</span>
            <button type="button" aria-label={`Remove ${place}`} className="shrink-0 pointer-coarse:p-3" onClick={() => onChange(places.filter((p) => p !== place), draft)}>
              <X className="size-3" />
            </button>
          </Badge>
        ))}
        <Input
          id={id}
          aria-label="Places"
          placeholder={places.length === 0 ? "Milan, Italy (press Enter to add more)" : "Add another"}
          value={draft}
          onChange={(e) => onChange(places, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              e.preventDefault()
              onChange(chosen, "")
            } else if (e.key === "Backspace" && !draft && places.length > 0) {
              onChange(places.slice(0, -1), "")
            }
          }}
          className="h-7 min-w-0 basis-40 flex-1 border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        {SUGGESTIONS.filter((name) => !places.includes(name)).map((name) => (
          <button
            key={name}
            type="button"
            className="rounded-full border px-2 py-0.5 hover:bg-muted pointer-coarse:min-h-9 pointer-coarse:px-3"
            onClick={() => onChange([...places, name], draft)}
          >
            {`+ ${name}`}
          </button>
        ))}
        {count > 1 && <span>{`${count} places, searched one by one.`}</span>}
      </div>
    </div>
  )
}
