"use client"

import { useEffect, useState } from "react"
import { Plus, Pencil, Trash2, ExternalLink } from "lucide-react"
import { toast } from "@/lib/toast"
import { formatDateShort } from "@/lib/utils"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"

interface Certification {
  id: string
  name: string
  issuer?: string | null
  date?: string | null
  url?: string | null
  expiryDate?: string | null
}

export function CertificationsList() {
  const [certifications, setCertifications] = useState<Certification[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: "",
    issuer: "",
    date: "",
    url: "",
    expiryDate: "",
  })
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    fetchCertifications()
  }, [])

  async function fetchCertifications() {
    try {
      const res = await fetch("/api/profile/certifications")
      if (!res.ok) throw new Error("Failed")
      const data: Certification[] = await res.json()
      setCertifications(data)
    } catch {
      toast.error("Failed to load certifications")
    } finally {
      setLoading(false)
    }
  }

  function openAdd() {
    setEditingId(null)
    setForm({ name: "", issuer: "", date: "", url: "", expiryDate: "" })
    setDialogOpen(true)
  }

  function openEdit(cert: Certification) {
    setEditingId(cert.id)
    setForm({
      name: cert.name,
      issuer: cert.issuer ?? "",
      date: cert.date
        ? new Date(cert.date).toISOString().split("T")[0]
        : "",
      url: cert.url ?? "",
      expiryDate: cert.expiryDate
        ? new Date(cert.expiryDate).toISOString().split("T")[0]
        : "",
    })
    setDialogOpen(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        issuer: form.issuer.trim() || null,
        date: form.date ? new Date(form.date).toISOString() : null,
        url: form.url.trim() || null,
        expiryDate: form.expiryDate
          ? new Date(form.expiryDate).toISOString()
          : null,
      }
      const method = editingId ? "PUT" : "POST"
      const url = editingId
        ? `/api/profile/certifications/${editingId}`
        : "/api/profile/certifications"
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error("Failed")
      toast.success(
        editingId ? "Certification updated" : "Certification added"
      )
      setDialogOpen(false)
      fetchCertifications()
    } catch {
      toast.error("Failed to save certification")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/profile/certifications/${id}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Failed")
      setCertifications((prev) => prev.filter((c) => c.id !== id))
      toast.success("Certification removed")
    } catch {
      toast.error("Failed to remove certification")
    }
  }

  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={openAdd}>
          <Plus className="size-4" /> Add Certification
        </Button>
      </div>

      {certifications.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No certifications yet.
          </CardContent>
        </Card>
      ) : (
        certifications.map((cert) => (
          <Card key={cert.id}>
            <CardContent className="flex items-center justify-between gap-3 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium">{cert.name}</p>
                  {cert.url && (
                    <a
                      href={cert.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {cert.issuer && `${cert.issuer}`}
                  {cert.issuer && cert.date && " · "}
                  {cert.date && formatDateShort(cert.date)}
                  {cert.expiryDate &&
                    ` · Expires ${formatDateShort(cert.expiryDate)}`}
                </p>
              </div>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openEdit(cert)}
                >
                  <Pencil className="size-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleDelete(cert.id)}
                >
                  <Trash2 className="size-3.5 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit Certification" : "Add Certification"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cert-name">Name</Label>
              <Input
                id="cert-name"
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cert-issuer">Issuer</Label>
              <Input
                id="cert-issuer"
                value={form.issuer}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, issuer: e.target.value }))
                }
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="cert-date">Date Earned</Label>
                <Input
                  id="cert-date"
                  type="date"
                  value={form.date}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, date: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cert-expiry">Expiry Date</Label>
                <Input
                  id="cert-expiry"
                  type="date"
                  value={form.expiryDate}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      expiryDate: e.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cert-url">Credential URL</Label>
              <Input
                id="cert-url"
                value={form.url}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, url: e.target.value }))
                }
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
