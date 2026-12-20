"use client"

import { useState, useEffect, useCallback } from "react"
import { useParams, useRouter } from "next/navigation"
import {
  ArrowLeft,
  ExternalLink,
  Building2,
  MapPin,
  FileText,
  Sparkles,
  Trash2,
  Calendar,
  Loader2,
  GitBranch,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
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
        if (data.followUpDate) setFollowUpDate(data.followUpDate.split("T")[0])
        if (data.interviewDate) setInterviewDate(data.interviewDate.split("T")[0])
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
      if (res.ok) {
        const updated = await res.json()
        setApplication((prev) => (prev ? { ...prev, status: updated.status } : prev))
        setStatusHistory((prev) => [
          { status: updated.status, date: new Date().toISOString() },
          ...prev,
        ])
      }
    } catch {
      console.error("Failed to update status")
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
    <div className="mx-auto max-w-3xl flex flex-col gap-6 p-4 sm:p-6">
      <Button variant="ghost" size="sm" onClick={() => router.push("/applications")} className="w-fit">
        <ArrowLeft className="size-4" />
        Back to Applications
      </Button>

      <Card>
        <CardContent className="flex flex-col gap-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <h1 className="text-xl font-semibold">{job.title}</h1>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Building2 className="size-4" />
                {job.company}
              </div>
              {job.location && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MapPin className="size-3.5" />
                  {job.location}
                </div>
              )}
            </div>
            {score != null && (
              <div
                className={cn(
                  "flex size-14 items-center justify-center rounded-full text-sm font-bold",
                  getScoreBg(score),
                  getScoreColor(score)
                )}
              >
                {Math.round(score)}%
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {job.sourceUrl && (
              <a
                href={job.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-sm text-primary hover:underline"
              >
                <ExternalLink className="size-3.5" />
                View Original Listing
              </a>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <StatusBadge status={application.status} />
            <Select value={application.status} onValueChange={(v) => v && handleStatusChange(v)}>
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s} value={s}>
                    {s.replace(/_/g, " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {isUpdating && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
          </div>

          <Separator />

          <StatusTimeline statuses={statusHistory} currentStatus={application.status} />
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

      {score != null && job.analysis && (
        <Card>
          <CardHeader>
            <CardTitle>Match Analysis</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{job.analysis.summary}</p>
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

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex flex-col gap-2 pt-4">
            <Label>Attached CV</Label>
            {application.cvVersion ? (
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-muted-foreground" />
                <span className="text-sm">{application.cvVersion.name || "CV Version"}</span>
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
            <Button variant="outline" size="sm" onClick={handleGenerateCv}>
              <Sparkles className="size-3.5" />
              Generate CV
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex flex-col gap-2 pt-4">
            <Label>Attached Cover Letter</Label>
            {application.coverLetterVersion ? (
              <div className="flex items-center gap-2">
                <FileText className="size-4 text-muted-foreground" />
                <span className="text-sm">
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
            <Button variant="outline" size="sm" onClick={handleGenerateCoverLetter}>
              <Sparkles className="size-3.5" />
              Generate Cover Letter
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {(application.status === "INTERVIEW_SCHEDULED" ||
          application.status === "INTERVIEW_COMPLETED" ||
          application.status === "TECHNICAL_ASSESSMENT") && (
          <Card>
            <CardContent className="flex flex-col gap-2 pt-4">
              <Label htmlFor="interview-date" className="flex items-center gap-1.5">
                <Calendar className="size-3.5" />
                Interview Date
              </Label>
              <Input
                id="interview-date"
                type="date"
                value={interviewDate}
                onChange={(e) => handleInterviewDateChange(e.target.value)}
              />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="flex flex-col gap-2 pt-4">
            <Label htmlFor="follow-up-date" className="flex items-center gap-1.5">
              <Calendar className="size-3.5" />
              Follow-up Date
            </Label>
            <Input
              id="follow-up-date"
              type="date"
              value={followUpDate}
              onChange={(e) => handleFollowUpDateChange(e.target.value)}
            />
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <DialogTrigger
            render={<Button variant="destructive" />}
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
