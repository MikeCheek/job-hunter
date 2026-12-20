"use client"

import { useState, useEffect, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  ExternalLink,
  Building2,
  MapPin,
  FileText,
  Sparkles,
  Trash2,
  Calendar,
  ChevronDown,
  Loader2,
  GitBranch,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { StatusBadge } from "@/components/applications/StatusBadge"
import { StatusTimeline } from "@/components/applications/StatusTimeline"
import { NotesEditor } from "@/components/applications/NotesEditor"
import { RecruitmentPipeline } from "@/components/applications/RecruitmentPipeline"
import { PipelineSetup } from "@/components/applications/PipelineSetup"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
  DialogClose,
} from "@/components/ui/dialog"
import { toast } from "@/lib/toast"
import { cn, getScoreColor, getScoreBg } from "@/lib/utils"
import type { Application, ApplicationStatus, Job, JobAnalysis, CvVersion, CoverLetterVersion } from "@prisma/client"

type ApplicationWithRelations = Application & {
  job: Job & { analysis?: JobAnalysis | null }
  cvVersion?: CvVersion | null
  coverLetterVersion?: CoverLetterVersion | null
}

const STATUS_OPTIONS = [
  "SAVED",
  "REVIEWING",
  "READY_TO_APPLY",
  "APPLIED",
  "INTERVIEW_SCHEDULED",
  "INTERVIEW_COMPLETED",
  "TECHNICAL_ASSESSMENT",
  "OFFER_RECEIVED",
  "NEGOTIATING",
  "ACCEPTED",
  "REJECTED",
  "WITHDRAWN",
]

export default function ApplicationDetailPage() {
  const params = useParams()
  const router = useRouter()
  const applicationId = params.id as string

  const [application, setApplication] = useState<ApplicationWithRelations | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isUpdating, setIsUpdating] = useState(false)
  const [statusHistory, setStatusHistory] = useState<{ status: string; date: string }[]>([])
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [followUpDate, setFollowUpDate] = useState("")
  const [interviewDate, setInterviewDate] = useState("")

  const fetchApplication = useCallback(async () => {
    try {
      setIsLoading(true)
      const res = await fetch(`/api/applications/${applicationId}`)
      if (res.ok) {
        const data = await res.json()
        setApplication(data)
        setFollowUpDate(data.followUpDate?.split("T")[0] ?? "")
        setInterviewDate(data.interviewDate?.split("T")[0] ?? "")
        setStatusHistory([
          { status: data.status, date: data.createdAt },
          ...(data.updatedAt !== data.createdAt
            ? [{ status: data.status, date: data.updatedAt }]
            : []),
        ])
      }
    } catch {
      console.error("Failed to fetch application")
    } finally {
      setIsLoading(false)
    }
  }, [applicationId])

  useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      fetchApplication()
    })
  }, [fetchApplication])

  async function handleStatusChange(status: string) {
    try {
      setIsUpdating(true)
      const res = await fetch(`/api/applications/${applicationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
      if (!res.ok) throw new Error("Status update failed")
      const updated = await res.json()
      setApplication((prev) => (prev ? { ...prev, status: updated.status } : prev))
      setStatusHistory((prev) => [
        { status: updated.status, date: new Date().toISOString() },
        ...prev,
      ])
    } catch {
      toast.error("Couldn't update the application status. Try again.")
    } finally {
      setIsUpdating(false)
    }
  }

  async function handleNotesBlur(notes: string) {
    try {
      const res = await fetch(`/api/applications/${applicationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      })
      if (res.ok) {
        setApplication((prev) => (prev ? { ...prev, notes } : prev))
      }
    } catch {
      console.error("Failed to save notes")
    }
  }

  async function handleFollowUpDateChange(date: string) {
    setFollowUpDate(date)
    try {
      await fetch(`/api/applications/${applicationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ followUpDate: date || null }),
      })
    } catch {
      console.error("Failed to update follow-up date")
    }
  }

  async function handleInterviewDateChange(date: string) {
    setInterviewDate(date)
    try {
      await fetch(`/api/applications/${applicationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interviewDate: date || null }),
      })
    } catch {
      console.error("Failed to update interview date")
    }
  }

  async function handleDelete() {
    try {
      const res = await fetch(`/api/applications/${applicationId}`, { method: "DELETE" })
      if (res.ok) {
        router.push("/applications")
      }
    } catch {
      console.error("Failed to delete application")
    }
  }

  async function handleGenerateCv() {
    try {
      const res = await fetch("/api/cv/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: application?.jobId }),
      })
      if (res.ok) fetchApplication()
    } catch {
      console.error("Failed to generate CV")
    }
  }

  async function handleGenerateCoverLetter() {
    try {
      const res = await fetch("/api/cover-letter/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: application?.jobId }),
      })
      if (res.ok) fetchApplication()
    } catch {
      console.error("Failed to generate cover letter")
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-16">
        <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  if (!application) {
    return (
      <div className="flex items-center justify-center p-16 text-muted-foreground">
        Application not found.
      </div>
    )
  }

  const { job } = application
  const score = job.analysis?.matchScore

  return (
    <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-4 px-4 py-6 sm:gap-6 sm:px-7 lg:px-9 lg:py-8">
      <Button variant="ghost" size="sm" className="w-fit" render={<Link href="/applications" />} nativeButton={false}>
        <ArrowLeft /> Back to Applications
      </Button>

      <header className="space-y-3">
        <h1 className="wrap-break-word text-3xl font-semibold tracking-tight sm:text-4xl">{job.title}</h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-2">
            <Building2 className="size-4 shrink-0" />
            <span className="wrap-break-word">{job.company}</span>
          </span>
          {job.location && (
            <span className="inline-flex min-w-0 items-center gap-2">
              <MapPin className="size-4 shrink-0" />
              <span className="wrap-break-word">{job.location}</span>
            </span>
          )}
          {job.sourceUrl && (
            <a href={job.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <ExternalLink className="size-4" /> Open original listing
            </a>
          )}
        </div>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Card className="border-t-2 border-t-primary/70">
            <CardHeader>
              <h2 className="text-lg font-semibold">Status and dates</h2>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="application-status">Status</Label>
                  <Select value={application.status} disabled={isUpdating} onValueChange={(v) => v && handleStatusChange(v)}>
                    <SelectTrigger id="application-status" aria-label="Change status" className="h-10 w-full">
                      <SelectValue><StatusBadge status={application.status} /></SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((status) => (
                        <SelectItem key={status} value={status}>
                          {status.toLowerCase().replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase())}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {isUpdating && <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Updating status...</p>}
                </div>

                <div className="min-w-0 space-y-2">
                  <Label htmlFor="follow-up-date" className="flex items-center gap-1.5">
                    <Calendar className="size-4" /> Follow-up date
                  </Label>
                  <Input id="follow-up-date" type="date" className="h-10" value={followUpDate} onChange={(e) => handleFollowUpDateChange(e.target.value)} />
                </div>

                {(interviewDate || application.status === "INTERVIEW_SCHEDULED" ||
                  application.status === "INTERVIEW_COMPLETED" || application.status === "TECHNICAL_ASSESSMENT") && (
                  <div className="min-w-0 space-y-2">
                    <Label htmlFor="interview-date" className="flex items-center gap-1.5">
                      <Calendar className="size-4" /> Interview date
                    </Label>
                    <Input id="interview-date" type="date" className="h-10" value={interviewDate} onChange={(e) => handleInterviewDateChange(e.target.value)} />
                  </div>
                )}
              </div>

              <details className="group/history border-t pt-2">
                <summary className="flex w-fit list-none items-center gap-2 rounded py-1.5 font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                  Status history <ChevronDown className="size-4 group-open/history:rotate-180" />
                </summary>
                <div className="pt-3"><StatusTimeline statuses={statusHistory} currentStatus={application.status} /></div>
              </details>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <NotesEditor
                value={application.notes || ""}
                onBlur={handleNotesBlur}
                placeholder="Add notes about this application..."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <GitBranch className="size-4" />
                Recruitment Pipeline
              </CardTitle>
            </CardHeader>
            <PipelineSetup
              applicationId={applicationId}
              currentPipelineId={application.pipelineId}
              onPipelineAssigned={fetchApplication}
            />
          </Card>

          <RecruitmentPipeline
            applicationId={applicationId}
            onStatusChange={(status) =>
              setApplication((prev) => (prev ? { ...prev, status: status as ApplicationStatus } : prev))
            }
          />
        </div>

        <aside aria-label="Application documents and match" className="min-w-0 space-y-4">
          <section aria-labelledby="application-documents" className="space-y-3">
            <h2 id="application-documents" className="text-lg font-semibold">Documents</h2>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              <Card>
                <CardContent className="flex flex-col gap-2">
                  <h3 className="font-semibold">CV</h3>
                  {application.cvVersion ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="size-4 text-muted-foreground" />
                      <span className="min-w-0 wrap-break-word text-sm">{application.cvVersion.name || "CV Version"}</span>
                      {application.cvVersion.pdfPath && (
                        <a
                          href={application.cvVersion.pdfPath}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline"
                        >
                          Download
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No CV attached</p>
                  )}
                  <Button variant="outline" size="sm" className="w-fit" onClick={handleGenerateCv}>
                    <Sparkles className="size-3.5" />
                    Generate CV
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex flex-col gap-2">
                  <h3 className="font-semibold">Cover letter</h3>
                  {application.coverLetterVersion ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText className="size-4 text-muted-foreground" />
                      <span className="min-w-0 wrap-break-word text-sm">
                        {application.coverLetterVersion.name || "Cover Letter Version"}
                      </span>
                      {application.coverLetterVersion.pdfPath && (
                        <a
                          href={application.coverLetterVersion.pdfPath}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-primary hover:underline"
                        >
                          Download
                        </a>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">No cover letter attached</p>
                  )}
                  <Button variant="outline" size="sm" className="w-fit" onClick={handleGenerateCoverLetter}>
                    <Sparkles className="size-3.5" />
                    Generate Cover Letter
                  </Button>
                </CardContent>
              </Card>
            </div>
          </section>

          {score != null && job.analysis && (
            <Card>
              <CardHeader>
                <CardTitle>Match analysis</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <span className={cn("w-fit rounded-md px-2 py-1 text-sm font-semibold", getScoreBg(score), getScoreColor(score))}>
                  {Math.round(score)}% match
                </span>
                <p className="wrap-break-word text-sm leading-relaxed text-muted-foreground">{job.analysis.summary}</p>
                <div className="flex flex-wrap gap-1.5">
                  {job.analysis.skillMatch.map((s) => (
                    <span key={s} className="rounded-md bg-green-100 px-2 py-0.5 text-xs text-green-800">
                      {s}
                    </span>
                  ))}
                </div>
                {job.analysis.skillGap.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {job.analysis.skillGap.map((s) => (
                      <span key={s} className="rounded-md bg-orange-100 px-2 py-0.5 text-xs text-orange-800">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </aside>
      </div>

      <div className="flex justify-end">
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogTrigger
            render={<Button variant="outline" className="text-destructive" />}
          >
            <Trash2 className="size-4" />
            Delete Application
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete Application</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              Are you sure you want to delete this application? This action cannot be undone.
            </p>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button variant="destructive" onClick={handleDelete}>
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
