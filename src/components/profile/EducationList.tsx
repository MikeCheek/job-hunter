"use client"

import { useEffect, useState } from "react"
import { Plus, Pencil, Trash2 } from "lucide-react"
import { toast } from "@/lib/toast"
import { formatDate } from "@/lib/utils"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { EducationForm } from "./EducationForm"

interface Education {
  id: string
  institution: string
  degree: string
  field?: string | null
  startDate: string
  endDate?: string | null
  gpa?: number | null
  description?: string | null
}

export function EducationList() {
  const [educations, setEducations] = useState<Education[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  useEffect(() => {
    fetchEducations()
  }, [])

  async function fetchEducations() {
    try {
      const res = await fetch("/api/profile/education")
      if (!res.ok) throw new Error("Failed")
      const data: Education[] = await res.json()
      setEducations(
        data.sort(
          (a, b) =>
            new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
        )
      )
    } catch {
      toast.error("Failed to load education")
    } finally {
      setLoading(false)
    }
  }

  async function handleSave(formData: {
    institution: string
    degree: string
    field: string
    startDate: string
    endDate: string
    gpa: string
    description: string
  }) {
    try {
      const payload = {
        ...formData,
        gpa: formData.gpa ? parseFloat(formData.gpa) : null,
      }
      const method = editingId ? "PUT" : "POST"
      const url = editingId
        ? `/api/profile/education/${editingId}`
        : "/api/profile/education"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(editingId ? "Education updated" : "Education added")
      setShowForm(false)
      setEditingId(null)
      fetchEducations()
    } catch {
      toast.error("Failed to save education")
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/profile/education/${id}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setEducations((prev) => prev.filter((e) => e.id !== id))
      toast.success("Education removed")
    } catch {
      toast.error("Failed to remove education")
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    )
  }

  const editingEdu = educations.find((e) => e.id === editingId)

  if (showForm || editingId) {
    return (
      <EducationForm
        initialData={
          editingEdu
            ? {
                ...editingEdu,
                id: editingId!,
                gpa: editingEdu.gpa?.toString(),
                field: editingEdu.field ?? undefined,
                endDate: editingEdu.endDate ?? undefined,
                description: editingEdu.description ?? undefined,
              }
            : undefined
        }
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
          <Plus className="size-4" /> Add Education
        </Button>
      </div>

      {educations.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No education entries yet.
          </CardContent>
        </Card>
      ) : (
        educations.map((edu) => (
          <Card key={edu.id}>
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle>{edu.degree}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {edu.institution}
                    {edu.field ? ` · ${edu.field}` : ""}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => setEditingId(edu.id)}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(edu.id)}
                  >
                    <Trash2 className="size-3.5 text-destructive" />
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-1">
              <p className="text-xs text-muted-foreground">
                {formatDate(edu.startDate)} –{" "}
                {edu.endDate ? formatDate(edu.endDate) : "Present"}
              </p>
              {edu.gpa != null && (
                <p className="text-sm">GPA: {edu.gpa}</p>
              )}
              {edu.description && (
                <p className="text-sm">{edu.description}</p>
              )}
            </CardContent>
            <Separator />
          </Card>
        ))
      )}
    </div>
  )
}
