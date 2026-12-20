"use client"

import { useEffect, useState, useMemo } from "react"
import { Plus, Pencil, Trash2, Merge, AlertTriangle } from "lucide-react"
import { toast } from "@/lib/toast"
import { formatDate, stringSimilarity } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ExperienceForm } from "./ExperienceForm"

interface Experience {
  id: string
  company: string
  position: string
  location?: string | null
  startDate: string
  endDate?: string | null
  current: boolean
  description?: string | null
  achievements: string[]
}

const DUPLICATE_THRESHOLD = 0.5

export function ExperienceList() {
  const [experiences, setExperiences] = useState<Experience[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [merging, setMerging] = useState<string | null>(null)

  useEffect(() => {
    fetchExperiences()
  }, [])

  async function fetchExperiences() {
    try {
      const res = await fetch("/api/profile/experience")
      if (!res.ok) throw new Error("Failed")
      const data: Experience[] = await res.json()
      setExperiences(
        data.sort(
          (a, b) =>
            new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
        )
      )
    } catch {
      toast.error("Failed to load experiences")
    } finally {
      setLoading(false)
    }
  }

  async function handleSave(formData: {
    company: string
    position: string
    location: string
    startDate: string
    endDate: string
    current: boolean
    description: string
    achievements: string[]
  }) {
    try {
      const method = editingId ? "PUT" : "POST"
      const url = editingId
        ? `/api/profile/experience/${editingId}`
        : "/api/profile/experience"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(editingId ? "Experience updated" : "Experience added")
      setShowForm(false)
      setEditingId(null)
      fetchExperiences()
    } catch {
      toast.error("Failed to save experience")
    }
  }

  // Flags each entry against every earlier entry in the list (so a pair is
  // only ever flagged once, on the later one) rather than every entry
  // against every other entry.
  const duplicateOf = useMemo(() => {
    const map = new Map<string, Experience>()
    experiences.forEach((exp, i) => {
      for (let j = 0; j < i; j++) {
        const other = experiences[j]
        const score = stringSimilarity(`${exp.position} ${exp.company}`, `${other.position} ${other.company}`)
        if (score >= DUPLICATE_THRESHOLD) {
          map.set(exp.id, other)
          break
        }
      }
    })
    return map
  }, [experiences])

  async function handleMerge(keep: Experience, discard: Experience) {
    setMerging(discard.id)
    try {
      const merged = {
        company: keep.company,
        position: keep.position,
        location: keep.location || discard.location || "",
        startDate: keep.startDate,
        endDate: keep.current ? "" : keep.endDate || discard.endDate || "",
        current: keep.current,
        description: keep.description || discard.description || "",
        achievements: Array.from(new Set([...keep.achievements, ...discard.achievements])),
      }
      const res = await fetch(`/api/profile/experience/${keep.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(merged),
      })
      if (!res.ok) throw new Error("Failed")
      const delRes = await fetch(`/api/profile/experience/${discard.id}`, { method: "DELETE" })
      if (!delRes.ok) throw new Error("Failed")
      toast.success("Merged into one entry")
      fetchExperiences()
    } catch {
      toast.error("Failed to merge — try editing manually instead")
    } finally {
      setMerging(null)
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/profile/experience/${id}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setExperiences((prev) => prev.filter((e) => e.id !== id))
      toast.success("Experience removed")
    } catch {
      toast.error("Failed to remove experience")
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    )
  }

  const editingExp = experiences.find((e) => e.id === editingId)

  if (showForm || editingId) {
    return (
      <ExperienceForm
        initialData={editingExp ? { ...editingExp, id: editingId!, location: editingExp.location ?? undefined, endDate: editingExp.endDate ?? undefined, description: editingExp.description ?? undefined } : undefined}
        onSave={handleSave}
        onCancel={() => {
          setShowForm(false)
          setEditingId(null)
        }}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setShowForm(true)}>
          <Plus className="size-4" /> Add Experience
        </Button>
      </div>

      {experiences.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No experiences added yet.
          </CardContent>
        </Card>
      ) : (
        experiences.map((exp) => {
          const dup = duplicateOf.get(exp.id)
          return (
          <Card key={exp.id}>
            {dup && (
              <div className="flex items-center justify-between gap-2 border-b bg-amber-500/5 px-4 py-2 text-xs">
                <span className="flex items-center gap-1.5 text-amber-700 dark:text-amber-500">
                  <AlertTriangle className="size-3.5" />
                  Looks similar to &quot;{dup.position} at {dup.company}&quot;
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 text-xs gap-1"
                  disabled={merging === exp.id}
                  onClick={() => handleMerge(dup, exp)}
                >
                  <Merge className="size-3" /> {merging === exp.id ? "Merging..." : "Merge"}
                </Button>
              </div>
            )}
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle>{exp.position}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {exp.company}
                    {exp.location ? ` · ${exp.location}` : ""}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setEditingId(exp.id)}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(exp.id)}
                  >
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {formatDate(exp.startDate)} –{" "}
                {exp.current ? "Present" : exp.endDate ? formatDate(exp.endDate) : ""}
              </p>
              {exp.description && (
                <p className="text-sm">{exp.description}</p>
              )}
              {exp.achievements.length > 0 && (
                <ul className="list-disc pl-5 text-sm">
                  {exp.achievements.map((ach, i) => (
                    <li key={i}>{ach}</li>
                  ))}
                </ul>
              )}
            </CardContent>
            <Separator />
          </Card>
          )
        })
      )}
    </div>
  )
}
