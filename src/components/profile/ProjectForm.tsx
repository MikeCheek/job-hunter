"use client"

import { useState } from "react"
import { X } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

interface ProjectFormData {
  name: string
  description: string
  url: string
  repoUrl: string
  technologies: string[]
  highlights: string[]
  source: string
}

interface ProjectFormProps {
  initialData?: Partial<ProjectFormData> & { id?: string }
  onSave: (data: ProjectFormData) => Promise<void>
  onCancel: () => void
}

export function ProjectForm({ initialData, onSave, onCancel }: ProjectFormProps) {
  const [form, setForm] = useState<ProjectFormData>({
    name: initialData?.name ?? "",
    description: initialData?.description ?? "",
    url: initialData?.url ?? "",
    repoUrl: initialData?.repoUrl ?? "",
    technologies: initialData?.technologies ?? [],
    highlights: initialData?.highlights ?? [],
    source: initialData?.source ?? "",
  })
  const [saving, setSaving] = useState(false)
  const [newTech, setNewTech] = useState("")
  const [newHighlight, setNewHighlight] = useState("")

  function updateField(field: keyof ProjectFormData, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function addTechnology() {
    if (!newTech.trim()) return
    setForm((prev) => ({
      ...prev,
      technologies: [...prev.technologies, newTech.trim()],
    }))
    setNewTech("")
  }

  function removeTechnology(index: number) {
    setForm((prev) => ({
      ...prev,
      technologies: prev.technologies.filter((_, i) => i !== index),
    }))
  }

  function addHighlight() {
    if (!newHighlight.trim()) return
    setForm((prev) => ({
      ...prev,
      highlights: [...prev.highlights, newHighlight.trim()],
    }))
    setNewHighlight("")
  }

  function removeHighlight(index: number) {
    setForm((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== index),
    }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      await onSave(form)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{initialData?.id ? "Edit Project" : "Add Project"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="proj-name">Project Name</Label>
            <Input
              id="proj-name"
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="proj-desc">Description</Label>
            <Textarea
              id="proj-desc"
              rows={3}
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="proj-url">Project URL</Label>
              <Input
                id="proj-url"
                value={form.url}
                onChange={(e) => updateField("url", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="proj-repo">Repository URL</Label>
              <Input
                id="proj-repo"
                value={form.repoUrl}
                onChange={(e) => updateField("repoUrl", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="proj-source">Source</Label>
            <Input
              id="proj-source"
              value={form.source}
              onChange={(e) => updateField("source", e.target.value)}
              placeholder="e.g. GitHub, Kaggle"
            />
          </div>

          <div className="space-y-2">
            <Label>Technologies</Label>
            <div className="flex flex-wrap gap-1.5">
              {form.technologies.map((tech, i) => (
                <Badge key={i} variant="secondary" className="gap-1">
                  {tech}
                  <button
                    type="button"
                    onClick={() => removeTechnology(i)}
                    className="rounded-full hover:bg-destructive/10 hover:text-destructive"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newTech}
                onChange={(e) => setNewTech(e.target.value)}
                placeholder="Add technology..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addTechnology()
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={addTechnology}>
                Add
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Highlights</Label>
            <div className="space-y-2">
              {form.highlights.map((h, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="flex-1 text-sm">• {h}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => removeHighlight(i)}
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newHighlight}
                onChange={(e) => setNewHighlight(e.target.value)}
                placeholder="Add highlight..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addHighlight()
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={addHighlight}>
                Add
              </Button>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
