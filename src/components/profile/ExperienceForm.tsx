"use client"

import { useState } from "react"
import { X } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"

interface ExperienceFormData {
  company: string
  position: string
  location: string
  startDate: string
  endDate: string
  current: boolean
  description: string
  achievements: string[]
}

interface ExperienceFormProps {
  initialData?: Partial<ExperienceFormData> & { id?: string }
  onSave: (data: ExperienceFormData) => Promise<void>
  onCancel: () => void
}

export function ExperienceForm({ initialData, onSave, onCancel }: ExperienceFormProps) {
  const [form, setForm] = useState<ExperienceFormData>({
    company: initialData?.company ?? "",
    position: initialData?.position ?? "",
    location: initialData?.location ?? "",
    startDate: initialData?.startDate
      ? new Date(initialData.startDate).toISOString().split("T")[0]
      : "",
    endDate: initialData?.endDate
      ? new Date(initialData.endDate).toISOString().split("T")[0]
      : "",
    current: initialData?.current ?? false,
    description: initialData?.description ?? "",
    achievements: initialData?.achievements ?? [],
  })
  const [saving, setSaving] = useState(false)
  const [newAchievement, setNewAchievement] = useState("")

  function updateField(field: keyof ExperienceFormData, value: string | boolean) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function addAchievement() {
    if (!newAchievement.trim()) return
    setForm((prev) => ({
      ...prev,
      achievements: [...prev.achievements, newAchievement.trim()],
    }))
    setNewAchievement("")
  }

  function removeAchievement(index: number) {
    setForm((prev) => ({
      ...prev,
      achievements: prev.achievements.filter((_, i) => i !== index),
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
        <CardTitle>{initialData?.id ? "Edit Experience" : "Add Experience"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="exp-company">Company</Label>
              <Input
                id="exp-company"
                value={form.company}
                onChange={(e) => updateField("company", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="exp-position">Position</Label>
              <Input
                id="exp-position"
                value={form.position}
                onChange={(e) => updateField("position", e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="exp-location">Location</Label>
            <Input
              id="exp-location"
              value={form.location}
              onChange={(e) => updateField("location", e.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="exp-start">Start Date</Label>
              <Input
                id="exp-start"
                type="date"
                value={form.startDate}
                onChange={(e) => updateField("startDate", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="exp-end">End Date</Label>
              <Input
                id="exp-end"
                type="date"
                value={form.endDate}
                onChange={(e) => updateField("endDate", e.target.value)}
                disabled={form.current}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Switch
              checked={form.current}
              onCheckedChange={(checked) => updateField("current", checked)}
            />
            <Label>Currently working here</Label>
          </div>

          <div className="space-y-2">
            <Label htmlFor="exp-description">Description</Label>
            <Textarea
              id="exp-description"
              rows={3}
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Achievements</Label>
            <div className="space-y-2">
              {form.achievements.map((ach, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="flex-1 text-sm">• {ach}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => removeAchievement(i)}
                  >
                    <X className="size-3" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newAchievement}
                onChange={(e) => setNewAchievement(e.target.value)}
                placeholder="Add an achievement..."
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    addAchievement()
                  }
                }}
              />
              <Button type="button" variant="outline" onClick={addAchievement}>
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
