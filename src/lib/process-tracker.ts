import { db } from "@/lib/db"
import type { Prisma } from "@prisma/client"

export interface ProcessStep {
  label: string
  status: "pending" | "running" | "done" | "failed"
  detail?: string
  startedAt?: string
  completedAt?: string
}

// Starts a new tracked process with its full planned step list declared
// upfront — every step starts "pending" so the widget can show the whole
// plan immediately, not just what's happened so far. Steps that turn out
// not to be needed (a conditional branch) can be left pending and the
// process still completes normally; they just won't show as done.
// Never throws; if writing to the DB fails, tracking is silently skipped
// rather than breaking whatever real work is being tracked.
export async function startProcess(type: string, label: string, plannedSteps: string[]): Promise<string | null> {
  try {
    const steps: ProcessStep[] = plannedSteps.map((stepLabel) => ({ label: stepLabel, status: "pending" }))
    const process = await db.processLog.create({
      data: { type, label, status: "running", steps: steps as unknown as Prisma.InputJsonValue },
    })
    return process.id
  } catch (err) {
    console.warn("[process-tracker] Failed to start process:", err instanceof Error ? err.message : err)
    return null
  }
}

async function updateStepStatus(
  processId: string | null,
  label: string,
  status: ProcessStep["status"],
  detail?: string
): Promise<void> {
  if (!processId) return
  try {
    const process = await db.processLog.findUnique({ where: { id: processId } })
    if (!process) return
    const steps = Array.isArray(process.steps) ? (process.steps as unknown as ProcessStep[]) : []
    const now = new Date().toISOString()
    const index = steps.findIndex((s) => s.label === label)
    if (index === -1) {
      // Not a planned step (e.g. a dynamic per-item step like "Searched
      // 'X'") — append it rather than dropping it silently.
      steps.push({
        label,
        status,
        detail,
        startedAt: status === "running" ? now : undefined,
        completedAt: status === "done" || status === "failed" ? now : undefined,
      })
    } else {
      steps[index] = {
        ...steps[index],
        status,
        detail: detail ?? steps[index].detail,
        startedAt: status === "running" ? now : steps[index].startedAt,
        completedAt: status === "done" || status === "failed" ? now : steps[index].completedAt,
      }
    }
    await db.processLog.update({ where: { id: processId }, data: { steps: steps as unknown as Prisma.InputJsonValue } })
  } catch (err) {
    console.warn("[process-tracker] Failed to update step:", err instanceof Error ? err.message : err)
  }
}

export function startStep(processId: string | null, label: string): Promise<void> {
  return updateStepStatus(processId, label, "running")
}

export function completeStep(processId: string | null, label: string, detail?: string): Promise<void> {
  return updateStepStatus(processId, label, "done", detail)
}

export function failStep(processId: string | null, label: string, detail?: string): Promise<void> {
  return updateStepStatus(processId, label, "failed", detail)
}

// Adds a step that wasn't part of the original plan — for dynamic,
// per-item work (e.g. one step per search keyword) where the exact
// count/labels aren't known until the process is already running.
export async function addDynamicStep(
  processId: string | null,
  label: string,
  status: ProcessStep["status"] = "done",
  detail?: string
): Promise<void> {
  await updateStepStatus(processId, label, status, detail)
}

export async function completeProcess(processId: string | null): Promise<void> {
  if (!processId) return
  try {
    // Mark any step still "pending" or "running" as done too — a process
    // completing successfully means everything it actually did is
    // finished, even if a step update was missed somewhere.
    const process = await db.processLog.findUnique({ where: { id: processId } })
    if (process) {
      const steps = Array.isArray(process.steps) ? (process.steps as unknown as ProcessStep[]) : []
      const now = new Date().toISOString()
      const closed = steps.map((s) =>
        s.status === "pending" || s.status === "running"
          ? { ...s, status: "done" as const, completedAt: now }
          : s
      )
      await db.processLog.update({
        where: { id: processId },
        data: { steps: closed as unknown as Prisma.InputJsonValue, status: "completed", completedAt: new Date() },
      })
      return
    }
    await db.processLog.update({ where: { id: processId }, data: { status: "completed", completedAt: new Date() } })
  } catch (err) {
    console.warn("[process-tracker] Failed to complete process:", err instanceof Error ? err.message : err)
  }
}

export async function failProcess(processId: string | null, errorMessage: string): Promise<void> {
  if (!processId) return
  try {
    const process = await db.processLog.findUnique({ where: { id: processId } })
    if (process) {
      const steps = Array.isArray(process.steps) ? (process.steps as unknown as ProcessStep[]) : []
      const now = new Date().toISOString()
      // Whichever step was actually running when the failure happened is
      // the one that failed; anything still pending stays pending rather
      // than being marked failed too, so the stepper shows exactly where
      // it stopped.
      const marked = steps.map((s) =>
        s.status === "running" ? { ...s, status: "failed" as const, detail: errorMessage, completedAt: now } : s
      )
      await db.processLog.update({
        where: { id: processId },
        data: { steps: marked as unknown as Prisma.InputJsonValue, status: "failed", completedAt: new Date(), errorMessage },
      })
      return
    }
    await db.processLog.update({
      where: { id: processId },
      data: { status: "failed", completedAt: new Date(), errorMessage },
    })
  } catch (err) {
    console.warn("[process-tracker] Failed to mark process failed:", err instanceof Error ? err.message : err)
  }
}
