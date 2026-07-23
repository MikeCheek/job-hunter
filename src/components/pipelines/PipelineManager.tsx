"use client"

import { useState, useEffect, useCallback } from "react"
import {
  GitBranch,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Pencil,
  Loader2,
  CheckCircle2,
  Star,
  GripVertical,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { StepForm } from "./StepForm"

interface PipelineStep {
  id: string
  name: string
  order: number
  color: string | null
}

interface Pipeline {
  id: string
  name: string
  isDefault: boolean
  steps: PipelineStep[]
  _count: { applications: number }
}

const PRESET_COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#3b82f6",
]

export function PipelineManager() {
  const [pipelines, setPipelines] = useState<Pipeline[]>([])
  const [loading, setLoading] = useState(true)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingPipeline, setEditingPipeline] = useState<Pipeline | null>(null)
  const [newName, setNewName] = useState("")
  const [newSteps, setNewSteps] = useState<{ name: string; color?: string }[]>([])
  const [editName, setEditName] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [addStepDialogOpen, setAddStepDialogOpen] = useState(false)
  const [addingToPipelineId, setAddingToPipelineId] = useState<string | null>(null)

  const fetchPipelines = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch("/api/pipelines")
      if (res.ok) {
        const data = await res.json()
        setPipelines(data)
      }
    } catch {
      console.error("Failed to fetch pipelines")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPipelines()
  }, [fetchPipelines])

  async function handleCreate() {
    if (!newName.trim() || newSteps.length === 0) return
    try {
      setSubmitting(true)
      const res = await fetch("/api/pipelines", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, steps: newSteps }),
      })
      if (res.ok) {
        setCreateDialogOpen(false)
        setNewName("")
        setNewSteps([])
        fetchPipelines()
      }
    } catch {
      console.error("Failed to create pipeline")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleUpdate() {
    if (!editingPipeline || !editName.trim()) return
    try {
      setSubmitting(true)
      const res = await fetch(`/api/pipelines/${editingPipeline.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName }),
      })
      if (res.ok) {
        setEditDialogOpen(false)
        setEditingPipeline(null)
        fetchPipelines()
      }
    } catch {
      console.error("Failed to update pipeline")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/pipelines/${id}`, { method: "DELETE" })
      if (res.ok) fetchPipelines()
    } catch {
      console.error("Failed to delete pipeline")
    }
  }

  async function handleSetDefault(id: string) {
    try {
      const res = await fetch(`/api/pipelines/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      })
      if (res.ok) fetchPipelines()
    } catch {
      console.error("Failed to set default")
    }
  }

  async function handleMoveStep(pipeline: Pipeline, stepIndex: number, direction: "up" | "down") {
    const steps = [...pipeline.steps]
    const targetIndex = direction === "up" ? stepIndex - 1 : stepIndex + 1
    if (targetIndex < 0 || targetIndex >= steps.length) return

    const temp = steps[stepIndex]
    steps[stepIndex] = steps[targetIndex]
    steps[targetIndex] = temp

    const reordered = steps.map((s, i) => ({ ...s, order: i }))

    setPipelines((prev) =>
      prev.map((p) => (p.id === pipeline.id ? { ...p, steps: reordered } : p))
    )

    try {
      await fetch(`/api/pipelines/${pipeline.id}/steps`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          steps: reordered.map((s) => ({ id: s.id, order: s.order })),
        }),
      })
    } catch {
      console.error("Failed to reorder steps")
      fetchPipelines()
    }
  }

  async function handleAddStep(name: string, color?: string) {
    if (!addingToPipelineId || !name.trim()) return
    try {
      setSubmitting(true)
      const res = await fetch(`/api/pipelines/${addingToPipelineId}/steps`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color }),
      })
      if (res.ok) {
        setAddStepDialogOpen(false)
        setAddingToPipelineId(null)
        fetchPipelines()
      }
    } catch {
      console.error("Failed to add step")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-16">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Recruitment Pipelines</h2>
          <p className="text-sm text-muted-foreground">
            Define custom step paths for your job applications
          </p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="size-4" />
          New Pipeline
        </Button>
      </div>

      {pipelines.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <GitBranch className="size-8 mb-3" />
            <p className="text-sm">No pipelines yet</p>
            <p className="text-xs mt-1">Create a pipeline to start tracking your recruitment process</p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {pipelines.map((pipeline) => (
            <Card key={pipeline.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{pipeline.name}</CardTitle>
                    {pipeline.isDefault && (
                      <Badge variant="secondary" className="gap-1">
                        <Star className="size-3" />
                        Default
                      </Badge>
                    )}
                    <Badge variant="outline">{pipeline.steps.length} steps</Badge>
                    {pipeline._count.applications > 0 && (
                      <Badge variant="outline">
                        {pipeline._count.applications} application{pipeline._count.applications !== 1 ? "s" : ""}
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {!pipeline.isDefault && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleSetDefault(pipeline.id)}
                        title="Set as default"
                      >
                        <Star className="size-3.5" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        setEditingPipeline(pipeline)
                        setEditName(pipeline.name)
                        setEditDialogOpen(true)
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleDelete(pipeline.id)}
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {pipeline.steps.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No steps defined</p>
                ) : (
                  <div className="flex flex-col gap-1">
                    {pipeline.steps.map((step, i) => (
                      <div key={step.id}>
                        <div className="flex items-center gap-2 py-1.5 px-2 rounded-md hover:bg-accent">
                          <GripVertical className="size-3.5 text-muted-foreground" />
                          <div
                            className="size-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: step.color || "#6b7280" }}
                          />
                          <span className="text-sm flex-1">{step.name}</span>
                          <span className="text-xs text-muted-foreground">#{i + 1}</span>
                          <div className="flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="size-6"
                              disabled={i === 0}
                              onClick={() => handleMoveStep(pipeline, i, "up")}
                            >
                              <ArrowUp className="size-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="size-6"
                              disabled={i === pipeline.steps.length - 1}
                              onClick={() => handleMoveStep(pipeline, i, "down")}
                            >
                              <ArrowDown className="size-3" />
                            </Button>
                          </div>
                        </div>
                        {i < pipeline.steps.length - 1 && (
                          <div className="ml-[18px] h-1 w-px bg-border" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setAddingToPipelineId(pipeline.id)
                    setAddStepDialogOpen(true)
                  }}
                >
                  <Plus className="size-3.5" />
                  Add Step
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Pipeline</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Pipeline Name</Label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Standard Tech Process"
              />
            </div>
            <StepForm steps={newSteps} onChange={setNewSteps} />
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button
              onClick={handleCreate}
              disabled={!newName.trim() || newSteps.length === 0 || submitting}
            >
              {submitting && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Pipeline</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label>Pipeline Name</Label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
            <Button onClick={handleUpdate} disabled={!editName.trim() || submitting}>
              {submitting && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={addStepDialogOpen} onOpenChange={setAddStepDialogOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Add Step</DialogTitle>
          </DialogHeader>
          <StepForm
            steps={[]}
            onChange={() => {}}
            singleMode
            onSingleSubmit={(name, color) => handleAddStep(name, color)}
            submitting={submitting}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
