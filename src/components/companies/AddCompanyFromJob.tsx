"use client"

import * as React from "react"
import { Building2, Loader2, Link2, AlertTriangle } from "lucide-react"
import { toast } from "@/lib/toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"

interface AddCompanyFromJobProps {
  companyName: string
}

export function AddCompanyFromJob({ companyName }: AddCompanyFromJobProps) {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState(companyName)
  const [website, setWebsite] = React.useState("")
  const [industry, setIndustry] = React.useState("")
  const [location, setLocation] = React.useState("")
  const [size, setSize] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [logoUrl, setLogoUrl] = React.useState("")
  const [linkedinUrl, setLinkedinUrl] = React.useState("")
  const [fetchingLinkedin, setFetchingLinkedin] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [success, setSuccess] = React.useState(false)

  React.useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      setName(companyName)
    })
  }, [companyName])

  async function handleFetchLinkedin() {
    if (!linkedinUrl.trim()) return
    setFetchingLinkedin(true)
    try {
      const res = await fetch("/api/companies/enrich-linkedin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: linkedinUrl.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to fetch from LinkedIn")

      if (data.name) setName(data.name)
      if (data.description) setDescription(data.description)
      if (data.website) setWebsite(data.website)
      if (data.industry) setIndustry(data.industry)
      if (data.location) setLocation(data.location)
      if (data.size) setSize(data.size)
      if (data.logoUrl) setLogoUrl(data.logoUrl)

      toast.success("Fetched from LinkedIn — review the fields below before saving")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to fetch from LinkedIn", {
        duration: 8000,
      })
    } finally {
      setFetchingLinkedin(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return

    setLoading(true)
    try {
      const res = await fetch("/api/companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          website: website.trim() || null,
          industry: industry.trim() || null,
          location: location.trim() || null,
          size: size.trim() || null,
          description: description.trim() || null,
          logoUrl: logoUrl.trim() || null,
        }),
      })

      if (res.ok) {
        setSuccess(true)
        setTimeout(() => {
          setOpen(false)
          setSuccess(false)
          setName(companyName)
          setWebsite("")
          setIndustry("")
          setLocation("")
          setSize("")
          setDescription("")
          setLogoUrl("")
          setLinkedinUrl("")
        }, 1500)
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || "Failed to save company")
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Building2 className="mr-1.5 size-3.5" />
        Track Company
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Track Company</DialogTitle>
          </DialogHeader>

          {success ? (
            <div className="py-4 text-center text-sm text-green-600">
              Company added successfully!
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2 rounded-lg border p-3">
                <Label className="text-xs text-muted-foreground">
                  Fetch details from LinkedIn (optional)
                </Label>
                <div className="flex gap-2">
                  <Input
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="linkedin.com/company/..."
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleFetchLinkedin}
                    disabled={fetchingLinkedin || !linkedinUrl.trim()}
                  >
                    {fetchingLinkedin ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Link2 className="size-3.5" />
                    )}
                    Fetch
                  </Button>
                </div>
                <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
                  <AlertTriangle className="size-3 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    LinkedIn requires being logged in for full company pages — this is best-effort
                    and may only fill in a few fields (or none). Fill in the rest manually if so.
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="quick-name">Company Name</Label>
                <Input
                  id="quick-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-website">Website</Label>
                <Input
                  id="quick-website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="quick-industry">Industry</Label>
                  <Input
                    id="quick-industry"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quick-size">Size</Label>
                  <Input
                    id="quick-size"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    placeholder="e.g. 51-200 employees"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-location">Location</Label>
                <Input
                  id="quick-location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="quick-description">Description</Label>
                <Textarea
                  id="quick-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={loading || !name.trim()}>
                  {loading ? (
                    <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                  ) : null}
                  Track
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
