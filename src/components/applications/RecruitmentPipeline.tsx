"use client"

import { useState, useEffect, useCallback } from "react"
import {
  CheckCircle2,
  Circle,
  Clock,
  XCircle,
  SkipForward,
  Calendar,
  User,
  StickyNote,
  Loader2,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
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
  DialogClose,
} from "@/components/ui/dialog"
import { cn, formatDateShort } from "@/lib/utils"
import type { StepStatus } from "@prisma/client"

interface PipelineStep {
  id: string
  name: string
  order: number
  color: string | null
}

interface ApplicationStepData {
  id: string
  stepId: string
  status: StepStatus
  notes: string | null
  scheduledDate: string | null
  completedDate: string | null
  interviewer: string | null
  step: PipelineStep
}

interface RecruitmentPipelineProps {
  applicationId: string
  // Called when a step update also changed the application's overall status.
  onStatusChange?: (status: string) => void
}

const STATUS_CONFIG: Record<
  StepStatus,
  { icon: typeof Circle; color: string; bg: string; label: string }
> = {
  PENDING: { icon: Circle, color: "text-muted-foreground", bg: "bg-muted", label: "Pending" },
  IN_PROGRESS: { icon: Clock, color: "text-blue-500", bg: "bg-blue-100", label: "In Progress" },
  COMPLETED: { icon: CheckCircle2, color: "text-green-500", bg: "bg-green-100", label: "Completed" },
  SKIPPED: { icon: SkipForward, color: "text-orange-500", bg: "bg-orange-100", label: "Skipped" },
  FAILED: { icon: XCircle, color: "text-red-500", bg: "bg-red-100", label: "Failed" },
}

export function RecruitmentPipeline({ applicationId, onStatusChange }: RecruitmentPipelineProps) {
  const [pipeline, setPipeline] = useState<PipelineStep[] | null>(null)
  const [appSteps, setAppSteps] = useState<ApplicationStepData[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedStep, setSelectedStep] = useState<ApplicationStepData | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [updating, setUpdating] = useState(false)

  const [editStatus, setEditStatus] = useState<StepStatus>("PENDING")
  const [editNotes, setEditNotes] = useState("")
  const [editScheduledDate, setEditScheduledDate] = useState("")
  const [editInterviewer, setEditInterviewer] = useState("")

  const fetchData = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch(`/api/applications/${applicationId}/pipeline`)
      if (res.ok) {
        const data = await res.json()
        setPipeline(data.pipeline?.steps || [])
        setAppSteps(data.applicationSteps || [])
      }
    } catch {
      console.error("Failed to fetch pipeline")
    } finally {
      setLoading(false)
    }
  }, [applicationId])

  useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      fetchData()
    })
  }, [fetchData])

  function handleStepClick(appStep: ApplicationStepData) {
    setSelectedStep(appStep)
    setEditStatus(appStep.status)
    setEditNotes(appStep.notes || "")
    setEditScheduledDate(appStep.scheduledDate ? appStep.scheduledDate.split("T")[0] : "")
    setEditInterviewer(appStep.interviewer || "")
    setDialogOpen(true)
  }

  async function handleSaveStep() {
    if (!selectedStep) return
    try {
      setUpdating(true)
      const res = await fetch(
        `/api/applications/${applicationId}/steps/${selectedStep.stepId}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: editStatus,
            notes: editNotes || null,
            scheduledDate: editScheduledDate || null,
            completedDate: editStatus === "COMPLETED" ? new Date().toISOString() : null,
            interviewer: editInterviewer || null,
          }),
        }
      )
      if (res.ok) {
        const { applicationStatus, ...updated } = await res.json()
        if (applicationStatus) onStatusChange?.(applicationStatus)
        setAppSteps((prev) =>
          prev.map((s) => (s.stepId === selectedStep.stepId ? { ...s, ...updated } : s))
        )
        setDialogOpen(false)
      }
    } catch {
      console.error("Failed to update step")
    } finally {
      setUpdating(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  if (!pipeline || pipeline.length === 0) {
    return null
  }

  const stepMap = new Map(appSteps.map((s) => [s.stepId, s]))

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recruitment Pipeline</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-start gap-1 overflow-x-auto pb-2">
            {pipeline.map((step, i) => {
              const appStep = stepMap.get(step.id)
              const status = appStep?.status || "PENDING"
              const config = STATUS_CONFIG[status]
              const Icon = config.icon

              return (
                <div key={step.id} className="flex items-center shrink-0">
                  <button
                    onClick={() =>
                      appStep && handleStepClick(appStep)
                    }
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-lg border p-3 min-w-[120px] transition-colors",
                      "hover:bg-accent cursor-pointer",
                      status === "IN_PROGRESS" && "border-blue-300 bg-blue-50/50",
                      status === "COMPLETED" && "border-green-300 bg-green-50/50"
                    )}
                  >
                    <div
                      className={cn(
                        "flex size-8 items-center justify-center rounded-full",
                        config.bg
                      )}
                    >
                      <Icon className={cn("size-4", config.color)} />
                    </div>
                    <span className="text-xs font-medium text-center leading-tight">
                      {step.name}
                    </span>
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                      {config.label}
                    </Badge>
                    {appStep?.completedDate && (
                      <span className="text-[10px] text-muted-foreground">
                        {formatDateShort(appStep.completedDate)}
                      </span>
                    )}
                  </button>
                  {i < pipeline.length - 1 && (
                    <div className="w-6 h-px bg-border shrink-0 mx-0.5 mt-[-16px]" />
                  )}
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{selectedStep?.step.name}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Status</Label>
              <Select value={editStatus} onValueChange={(v) => v && setEditStatus(v as StepStatus)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                    <SelectItem key={key} value={key}>
                      <span className="flex items-center gap-2">
                        <cfg.icon className={cn("size-3.5", cfg.color)} />
                        {cfg.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="step-interviewer" className="flex items-center gap-1.5">
                <User className="size-3.5" />
                Interviewer
              </Label>
              <Input
                id="step-interviewer"
                value={editInterviewer}
                onChange={(e) => setEditInterviewer(e.target.value)}
                placeholder="Interviewer name"
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="step-date" className="flex items-center gap-1.5">
                <Calendar className="size-3.5" />
                Scheduled Date
              </Label>
              <Input
                id="step-date"
                type="date"
                value={editScheduledDate}
                onChange={(e) => setEditScheduledDate(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="step-notes" className="flex items-center gap-1.5">
                <StickyNote className="size-3.5" />
                Notes
              </Label>
              <Textarea
                id="step-notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Add notes for this step..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button onClick={handleSaveStep} disabled={updating}>
              {updating && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
