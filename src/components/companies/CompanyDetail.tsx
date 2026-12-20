"use client"

import * as React from "react"
import {
  Star,
  ExternalLink,
  Building2,
  Loader2,
  Trash2,
  CheckCircle2,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { Separator } from "@/components/ui/separator"
import { ListPagination, ListPageSize, useListPagination } from "@/components/shared/ListPagination"
import { Label } from "@/components/ui/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { cn, formatRelativeTime } from "@/lib/utils"

interface Job {
  id: string
  title: string
  url?: string | null
  location?: string | null
  postedDate?: string | null
  isNew: boolean
}

interface Company {
  id: string
  name: string
  website?: string | null
  careerPageUrl?: string | null
  logoUrl?: string | null
  industry?: string | null
  location?: string | null
  size?: string | null
  description?: string | null
  notes?: string | null
  isFavourite: boolean
  lastChecked?: string | null
  jobs: Job[]
}

interface CompanyDetailProps {
  company: Company
  onUpdate: () => void
}

export function CompanyDetail({ company, onUpdate }: CompanyDetailProps) {
  const router = useRouter()
  const [checking, setChecking] = React.useState(false)
  const [notes, setNotes] = React.useState(company.notes || "")
  const [savingNotes, setSavingNotes] = React.useState(false)
  const [showDelete, setShowDelete] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const [checkResult, setCheckResult] = React.useState<string | null>(null)

  const pagination = useListPagination(company.jobs, company.id)

  React.useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      setNotes(company.notes || "")
    })
  }, [company.notes])

  async function handleCheckJobs() {
    setChecking(true)
    setCheckResult(null)
    try {
      const res = await fetch(`/api/companies/${company.id}/check`, {
        method: "POST",
      })
      const data = await res.json()
      if (!res.ok) {
        setCheckResult(data.error || "Failed to check for jobs")
      } else {
        setCheckResult(
          data.newJobsCount === 0
            ? "No new jobs found"
            : `Found ${data.newJobsCount} new job(s)`
        )
        onUpdate()
      }
    } catch {
      setCheckResult("Failed to check for jobs")
    } finally {
      setChecking(false)
    }
  }

  async function handleSaveNotes() {
    setSavingNotes(true)
    try {
      await fetch(`/api/companies/${company.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      })
      onUpdate()
    } finally {
      setSavingNotes(false)
    }
  }

  async function handleToggleFavourite() {
    await fetch(`/api/companies/${company.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavourite: !company.isFavourite }),
    })
    onUpdate()
  }

  async function handleMarkSeen(jobId: string | "all") {
    await fetch(`/api/companies/${company.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seenJobIds: jobId === "all" ? "all" : [jobId] }),
    })
    onUpdate()
  }

  async function handleDelete() {
    setDeleting(true)
    try {
      await fetch(`/api/companies/${company.id}`, { method: "DELETE" })
      router.push("/companies")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          {company.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary external logo / uploaded avatar URLs; next/image would need every domain whitelisted
            <img
              src={company.logoUrl}
              alt={company.name}
              className="size-16 rounded object-cover"
            />
          ) : (
            <div className="flex size-16 items-center justify-center rounded bg-muted">
              <Building2 className="size-8 text-muted-foreground" />
            </div>
          )}
          <div>
            <div className="flex items-center gap-2">
              <h1 className="min-w-0 wrap-break-word text-2xl font-semibold tracking-tight">{company.name}</h1>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={handleToggleFavourite}
              >
                <Star
                  className={cn(
                    "size-5",
                    company.isFavourite
                      ? "fill-yellow-400 text-yellow-400"
                      : "text-muted-foreground"
                  )}
                />
              </Button>
            </div>
            <div className="mt-1 flex flex-wrap gap-2">
              {company.industry && <Badge variant="secondary">{company.industry}</Badge>}
              {company.size && <Badge variant="outline">{company.size} employees</Badge>}
              {company.location && (
                <span className="text-sm text-muted-foreground">{company.location}</span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-sm text-muted-foreground">
              {company.website && (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  Website <ExternalLink className="size-3" />
                </a>
              )}
              {company.careerPageUrl && (
                <a
                  href={company.careerPageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  Career Page <ExternalLink className="size-3" />
                </a>
              )}
            </div>
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            onClick={handleCheckJobs}
            disabled={checking || !company.careerPageUrl}
            className="gap-1.5"
          >
            {checking ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCircle2 className="size-4" />
            )}
            Check for New Jobs
          </Button>
          <Button
            variant="destructive"
            size="icon"
            onClick={() => setShowDelete(true)}
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </div>

      {checkResult && (
        <div
          className={cn(
            "rounded-lg border p-3 text-sm",
            checkResult.includes("Failed") || checkResult.includes("No new")
              ? "bg-muted"
              : "border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200"
          )}
        >
          {checkResult}
        </div>
      )}

      {!company.careerPageUrl && (
        <p className="text-sm text-muted-foreground">
          Set a career page URL to enable job checking.
        </p>
      )}

      {/* Description */}
      {company.description && (
        <div>
          <h3 className="mb-1 text-sm font-medium">Description</h3>
          <p className="text-sm text-muted-foreground">{company.description}</p>
        </div>
      )}

      <Separator />

      {/* Notes */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <Label>Notes</Label>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSaveNotes}
            disabled={savingNotes || notes === (company.notes || "")}
          >
            {savingNotes ? "Saving..." : "Save Notes"}
          </Button>
        </div>
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Add notes about this company..."
          rows={4}
        />
      </div>

      <Separator />

      {/* Jobs Table */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="company-jobs" tabIndex={-1} className="scroll-mt-20 text-lg font-medium">
            Tracked Jobs ({company.jobs.length})
          </h2>
          {company.jobs.length > 10 && <ListPageSize {...pagination} />}
        </div>
        {company.jobs.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No jobs tracked yet. Check the career page to find jobs.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Posted</TableHead>
                    <TableHead className="w-[100px]">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pagination.entries.map((job) => (
                    <TableRow key={job.id}>
                      <TableCell>
                        {job.url ? (
                          <a
                            href={job.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-64 items-center gap-1 whitespace-normal font-medium hover:underline"
                          >
                            {job.title}
                            <ExternalLink className="size-3" />
                          </a>
                        ) : (
                          <span className="block max-w-64 whitespace-normal wrap-break-word font-medium">{job.title}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {job.location || "-"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {job.postedDate
                          ? formatRelativeTime(new Date(job.postedDate))
                          : "-"}
                      </TableCell>
                      <TableCell>
                        {job.isNew ? (
                          <button
                            type="button"
                            title="Mark as seen"
                            onClick={() => handleMarkSeen(job.id)}
                          >
                            <Badge className="bg-green-500 text-white text-xs hover:bg-green-600">
                              New
                            </Badge>
                          </button>
                        ) : (
                          <Badge variant="secondary" className="text-xs">
                            Seen
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ListPagination label="Company jobs pagination" headingId="company-jobs" {...pagination} />
          </div>
        )}
      </div>

      {/* Delete Confirmation */}
      <Dialog open={showDelete} onOpenChange={setShowDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Company</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Are you sure you want to delete <strong>{company.name}</strong>?
            This will also delete all tracked jobs. This action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDelete(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleting}
            >
              {deleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
