"use client"

import { useEffect, useState } from "react"
import { ChevronUp, ChevronDown, Loader2, CheckCircle2, XCircle, History, X, Circle } from "lucide-react"
import { cn } from "@/lib/utils"

interface ProcessStep {
  label: string
  status: "pending" | "running" | "done" | "failed"
  detail?: string
}

interface ProcessLog {
  id: string
  type: string
  label: string
  status: "running" | "completed" | "failed"
  steps: ProcessStep[]
  errorMessage: string | null
  startedAt: string
  completedAt: string | null
}

const POLL_INTERVAL_MS = 1500
const IDLE_POLL_INTERVAL_MS = 4000

function StepRow({ step }: { step: ProcessStep }) {
  return (
    <div className={cn("flex items-start gap-2 py-1 text-xs", step.status === "pending" && "opacity-50")}>
      {step.status === "done" && <CheckCircle2 className="size-3.5 shrink-0 mt-0.5 text-green-600" />}
      {step.status === "failed" && <XCircle className="size-3.5 shrink-0 mt-0.5 text-destructive" />}
      {step.status === "running" && <Loader2 className="size-3.5 shrink-0 mt-0.5 animate-spin text-primary" />}
      {step.status === "pending" && <Circle className="size-3.5 shrink-0 mt-0.5 text-muted-foreground" />}
      <div className="min-w-0 flex-1">
        <p className={cn("truncate", step.status === "running" && "font-medium")}>{step.label}</p>
        {step.detail && <p className="text-muted-foreground truncate">{step.detail}</p>}
      </div>
    </div>
  )
}

function ProcessCard({ process, expanded, onToggle }: { process: ProcessLog; expanded: boolean; onToggle: () => void }) {
  const doneCount = process.steps.filter((s) => s.status === "done").length
  const currentStep = process.steps.find((s) => s.status === "running")
  return (
    <div className="w-[min(20rem,calc(100vw-2rem))] rounded-lg border bg-background shadow-lg overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left hover:bg-accent"
      >
        <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
        <div className="flex-1 min-w-0">
          <p className="truncate text-sm font-medium">{process.label}</p>
          <p className="truncate text-xs text-muted-foreground">
            {currentStep ? currentStep.label : "Working..."} · {doneCount}/{process.steps.length}
          </p>
        </div>
        {expanded ? <ChevronDown className="size-4 shrink-0" /> : <ChevronUp className="size-4 shrink-0" />}
      </button>
      {expanded && (
        <div className="max-h-64 overflow-y-auto border-t px-3 py-2">
          {process.steps.length === 0 ? (
            <p className="py-2 text-xs text-muted-foreground">Starting...</p>
          ) : (
            process.steps.map((step, i) => <StepRow key={i} step={step} />)
          )}
        </div>
      )}
    </div>
  )
}

export function ProcessTrackerWidget() {
  const [active, setActive] = useState<ProcessLog[]>([])
  const [recent, setRecent] = useState<ProcessLog[]>([])
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [historyOpen, setHistoryOpen] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function poll(): Promise<boolean> {
      try {
        const res = await fetch("/api/processes")
        if (!res.ok) return false
        const data = await res.json()
        if (cancelled) return false
        setActive(data.active || [])
        setRecent(data.recent || [])
        // Auto-expand a newly-appeared active process by default.
        setExpandedIds((prev) => {
          const next = new Set(prev)
          for (const p of data.active || []) {
            if (!next.has(p.id) && prev.size === 0) next.add(p.id)
          }
          return next
        })
        return (data.active || []).length > 0
      } catch {
        // Skip this poll silently — not worth surfacing an error for a
        // background status widget.
        return false
      }
    }

    // Poll fast only while something is running; when idle, back off so
    // every open tab isn't hitting the DB every 1.5s forever.
    let timer: ReturnType<typeof setTimeout> | null = null
    async function loop() {
      const hasActive = await poll()
      if (cancelled) return
      const delay = document.hidden ? IDLE_POLL_INTERVAL_MS * 2 : hasActive ? POLL_INTERVAL_MS : IDLE_POLL_INTERVAL_MS
      timer = setTimeout(loop, delay)
    }
    // Wake up immediately when a new process is started from this tab.
    function onFocus() {
      if (timer) clearTimeout(timer)
      loop()
    }
    window.addEventListener("focus", onFocus)
    loop()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
      window.removeEventListener("focus", onFocus)
    }
  }, [])

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (active.length === 0 && recent.length === 0) return null

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-4 z-40 flex items-end lg:bottom-4 flex-col-reverse gap-2">
      {active.length === 0 ? (
        historyOpen ? (
          <div className="w-[min(20rem,calc(100vw-2rem))] rounded-lg border bg-background shadow-lg overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2.5 border-b">
              <span className="text-sm font-medium">Recent activity</span>
              <button type="button" onClick={() => setHistoryOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="size-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {recent.length === 0 ? (
                <p className="px-3 py-4 text-center text-xs text-muted-foreground">No past processes yet.</p>
              ) : (
                recent.map((p) => (
                  <div key={p.id} className="border-b last:border-b-0 px-3 py-2">
                    <div className="flex items-center gap-2 text-sm">
                      {p.status === "completed" ? (
                        <CheckCircle2 className="size-3.5 shrink-0 text-green-600" />
                      ) : (
                        <XCircle className="size-3.5 shrink-0 text-destructive" />
                      )}
                      <span className="flex-1 min-w-0 truncate">{p.label}</span>
                    </div>
                    <p className="pl-[22px] text-xs text-muted-foreground">
                      {p.completedAt ? new Date(p.completedAt).toLocaleString() : ""}
                      {p.errorMessage ? ` — ${p.errorMessage}` : ""}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="hidden size-11 items-center lg:flex justify-center rounded-full border bg-background shadow-lg hover:bg-accent"
            title="Recent activity"
          >
            <History className="size-5 text-muted-foreground" />
          </button>
        )
      ) : (
        active.map((p) => (
          <ProcessCard
            key={p.id}
            process={p}
            expanded={expandedIds.has(p.id)}
            onToggle={() => toggleExpanded(p.id)}
          />
        ))
      )}
    </div>
  )
}
