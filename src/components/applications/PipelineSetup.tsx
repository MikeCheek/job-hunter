"use client"

import { useState, useEffect, useCallback } from "react"
import { GitBranch, Loader2, Settings2 } from "lucide-react"
import { CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import Link from "next/link"

interface PipelineSummary {
  id: string
  name: string
  isDefault: boolean
  steps: { id: string; name: string }[]
  _count: { applications: number }
}

interface PipelineSetupProps {
  applicationId: string
  currentPipelineId?: string | null
  onPipelineAssigned?: () => void
}

export function PipelineSetup({
  applicationId,
  currentPipelineId,
  onPipelineAssigned,
}: PipelineSetupProps) {
  const [pipelines, setPipelines] = useState<PipelineSummary[]>([])
  const [selectedId, setSelectedId] = useState<string>(currentPipelineId || "")
  const [loading, setLoading] = useState(true)
  const [assigning, setAssigning] = useState(false)

  const fetchPipelines = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fetch("/api/pipelines")
      if (res.ok) {
        const data = await res.json()
        setPipelines(data)
        if (!currentPipelineId && data.length > 0) {
          const def = data.find((p: PipelineSummary) => p.isDefault)
          if (def) setSelectedId(def.id)
        }
      }
    } catch {
      console.error("Failed to fetch pipelines")
    } finally {
      setLoading(false)
    }
  }, [currentPipelineId])

  useEffect(() => {
    // Deferred: running the loader/setters synchronously inside the effect
    // triggers an extra cascading render (react-hooks/set-state-in-effect).
    queueMicrotask(() => {
      fetchPipelines()
    })
  }, [fetchPipelines])

  async function handleAssign() {
    if (!selectedId) return
    try {
      setAssigning(true)
      const res = await fetch(`/api/applications/${applicationId}/pipeline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pipelineId: selectedId }),
      })
      if (res.ok) {
        onPipelineAssigned?.()
      }
    } catch {
      console.error("Failed to assign pipeline")
    } finally {
      setAssigning(false)
    }
  }

  if (loading) {
    return (
      <CardContent className="flex items-center justify-center py-4">
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      </CardContent>
    )
  }

  return (
    <CardContent className="flex flex-col gap-3 pt-4">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <GitBranch className="size-4" />
        {currentPipelineId ? "Pipeline assigned" : "No pipeline assigned"}
      </div>

      <div className="flex items-center gap-2">
        <Select
          value={selectedId}
          onValueChange={(v) => { if (v) setSelectedId(v) }}
        >
          <SelectTrigger className="flex-1">
            <SelectValue placeholder="Select a pipeline" />
          </SelectTrigger>
          <SelectContent>
            {pipelines.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                <span className="flex items-center gap-2">
                  {p.name}
                  <Badge variant="secondary" className="text-[10px] ml-1">
                    {p.steps.length} steps
                  </Badge>
                  {p.isDefault && (
                    <Badge variant="outline" className="text-[10px]">
                      Default
                    </Badge>
                  )}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          size="sm"
          onClick={handleAssign}
          disabled={!selectedId || assigning || selectedId === currentPipelineId}
        >
          {assigning ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            "Apply"
          )}
        </Button>
      </div>

      <Link href="/pipelines" className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1">
        <Settings2 className="size-3" />
        Manage pipelines
      </Link>
    </CardContent>
  )
}
