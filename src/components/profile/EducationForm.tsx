"use client"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"

interface EducationFormData {
  institution: string
  degree: string
  field: string
  startDate: string
  endDate: string
  gpa: string
  description: string
}

interface EducationFormProps {
  initialData?: Partial<EducationFormData> & { id?: string }
  onSave: (data: EducationFormData) => Promise<void>
  onCancel: () => void
}

export function EducationForm({ initialData, onSave, onCancel }: EducationFormProps) {
  const [form, setForm] = useState<EducationFormData>({
    institution: initialData?.institution ?? "",
    degree: initialData?.degree ?? "",
    field: initialData?.field ?? "",
    startDate: initialData?.startDate
      ? new Date(initialData.startDate).toISOString().split("T")[0]
      : "",
    endDate: initialData?.endDate
      ? new Date(initialData.endDate).toISOString().split("T")[0]
      : "",
    gpa: initialData?.gpa?.toString() ?? "",
    description: initialData?.description ?? "",
  })
  const [saving, setSaving] = useState(false)

  function updateField(field: keyof EducationFormData, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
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
        <CardTitle>{initialData?.id ? "Edit Education" : "Add Education"}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edu-institution">Institution</Label>
            <Input
              id="edu-institution"
              value={form.institution}
              onChange={(e) => updateField("institution", e.target.value)}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edu-degree">Degree</Label>
              <Input
                id="edu-degree"
                value={form.degree}
                onChange={(e) => updateField("degree", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edu-field">Field of Study</Label>
              <Input
                id="edu-field"
                value={form.field}
                onChange={(e) => updateField("field", e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="edu-start">Start Date</Label>
              <Input
                id="edu-start"
                type="date"
                value={form.startDate}
                onChange={(e) => updateField("startDate", e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edu-end">End Date</Label>
              <Input
                id="edu-end"
                type="date"
                value={form.endDate}
                onChange={(e) => updateField("endDate", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edu-gpa">GPA</Label>
              <Input
                id="edu-gpa"
                value={form.gpa}
                onChange={(e) => updateField("gpa", e.target.value)}
                placeholder="e.g. 3.8"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edu-description">Description</Label>
            <Textarea
              id="edu-description"
              rows={3}
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
            />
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
