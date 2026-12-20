"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const SIZE_OPTIONS = [
  "1-10",
  "11-50",
  "51-200",
  "201-500",
  "501-1000",
  "1001-5000",
  "5000+",
]

const INDUSTRY_OPTIONS = [
  "Technology",
  "Finance",
  "Healthcare",
  "Education",
  "E-commerce",
  "Consulting",
  "Media",
  "Gaming",
  "Automotive",
  "Other",
]

interface CompanyFormData {
  name: string
  website: string
  careerPageUrl: string
  logoUrl: string
  industry: string
  location: string
  size: string
  description: string
  notes: string
  isFavourite: boolean
}

interface CompanyFormProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialData?: Partial<CompanyFormData> & { id?: string }
  onSuccess?: () => void
}

const defaultData: CompanyFormData = {
  name: "",
  website: "",
  careerPageUrl: "",
  logoUrl: "",
  industry: "",
  location: "",
  size: "",
  description: "",
  notes: "",
  isFavourite: false,
}

export function CompanyForm({
  open,
  onOpenChange,
  initialData,
  onSuccess,
}: CompanyFormProps) {
  const isEditing = !!initialData?.id
  const [loading, setLoading] = React.useState(false)
  const [form, setForm] = React.useState<CompanyFormData>({
    ...defaultData,
    ...initialData,
  })

  React.useEffect(() => {
    if (open) {
      // Deferred: running the loader/setters synchronously inside the effect
      // triggers an extra cascading render (react-hooks/set-state-in-effect).
      queueMicrotask(() => {
        setForm({ ...defaultData, ...initialData })
      })
    }
  }, [open, initialData])

  const updateField = (field: keyof CompanyFormData, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return

    setLoading(true)
    try {
      const url = isEditing
        ? `/api/companies/${initialData!.id}`
        : "/api/companies"
      const method = isEditing ? "PUT" : "POST"

      const payload = {
        ...form,
        website: form.website || null,
        careerPageUrl: form.careerPageUrl || null,
        logoUrl: form.logoUrl || null,
        industry: form.industry || null,
        location: form.location || null,
        size: form.size || null,
        description: form.description || null,
        notes: form.notes || null,
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!res.ok) throw new Error("Failed to save company")

      onOpenChange(false)
      onSuccess?.()
    } catch (error) {
      console.error(error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Company" : "Add Company"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">Company Name *</Label>
            <Input
              id="name"
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                value={form.website}
                onChange={(e) => updateField("website", e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="careerPageUrl">Career Page URL</Label>
              <Input
                id="careerPageUrl"
                value={form.careerPageUrl}
                onChange={(e) => updateField("careerPageUrl", e.target.value)}
                placeholder="https://..."
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="logoUrl">Logo URL</Label>
            <Input
              id="logoUrl"
              value={form.logoUrl}
              onChange={(e) => updateField("logoUrl", e.target.value)}
              placeholder="https://..."
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Industry</Label>
              <Select
                value={form.industry}
                onValueChange={(v) => v && updateField("industry", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select industry" />
                </SelectTrigger>
                <SelectContent>
                  {INDUSTRY_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Size</Label>
              <Select
                value={form.size}
                onValueChange={(v) => v && updateField("size", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select size" />
                </SelectTrigger>
                <SelectContent>
                  {SIZE_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt} employees
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">Location</Label>
            <Input
              id="location"
              value={form.location}
              onChange={(e) => updateField("location", e.target.value)}
              placeholder="City, Country"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={form.description}
              onChange={(e) => updateField("description", e.target.value)}
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea
              id="notes"
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              rows={3}
            />
          </div>

          <div className="flex items-center gap-2">
            <Switch
              id="isFavourite"
              checked={form.isFavourite}
              onCheckedChange={(v) => updateField("isFavourite", v)}
            />
            <Label htmlFor="isFavourite">Favourite</Label>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !form.name.trim()}>
              {loading ? "Saving..." : isEditing ? "Save Changes" : "Add Company"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
