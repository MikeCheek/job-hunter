import type { ApplicationStatus, StepStatus } from "@prisma/client"

// Applications have two progress trackers: the overall status (SAVED …
// ACCEPTED) and, optionally, per-step pipeline progress. This keeps them
// in sync in one direction: updating a pipeline step can move the overall
// status forward (never backward), based on what the step is called.

const STATUS_RANK: Record<ApplicationStatus, number> = {
  SAVED: 0,
  REVIEWING: 1,
  READY_TO_APPLY: 2,
  APPLIED: 3,
  INTERVIEW_SCHEDULED: 4,
  TECHNICAL_ASSESSMENT: 5,
  INTERVIEW_COMPLETED: 6,
  OFFER_RECEIVED: 7,
  NEGOTIATING: 8,
  ACCEPTED: 9,
  REJECTED: 10,
  WITHDRAWN: 10,
}

const TERMINAL: ApplicationStatus[] = ["ACCEPTED", "REJECTED", "WITHDRAWN"]

export function statusImpliedByStep(
  stepName: string,
  stepStatus: StepStatus,
  hasScheduledDate: boolean
): ApplicationStatus | null {
  const name = stepName.toLowerCase()
  const active = stepStatus === "IN_PROGRESS" || stepStatus === "COMPLETED"

  if (stepStatus === "FAILED") return "REJECTED"
  if (/offer|proposta/.test(name) && active) return "OFFER_RECEIVED"
  if (/negotiat/.test(name) && active) return "NEGOTIATING"
  // Interviews first: "Technical interview" is an interview, not a test.
  if (/interview|screen|call|onsite|on-site|meeting|colloquio|hr\b/.test(name)) {
    if (stepStatus === "COMPLETED") return "INTERVIEW_COMPLETED"
    if (stepStatus === "IN_PROGRESS" || hasScheduledDate) return "INTERVIEW_SCHEDULED"
  }
  if (/assess|test|challenge|assignment|take.?home|coding|technical|case study/.test(name) && active) {
    return "TECHNICAL_ASSESSMENT"
  }
  if (/appl|submit|candidatura/.test(name) && stepStatus === "COMPLETED") return "APPLIED"
  // Any other step being worked on means the application is at least sent.
  if (active) return "APPLIED"
  return null
}

// The status the application should have after a step update, or null to
// leave it unchanged. Terminal statuses are never changed automatically,
// and the status only ever moves forward (except to REJECTED).
export function nextApplicationStatus(
  current: ApplicationStatus,
  implied: ApplicationStatus | null
): ApplicationStatus | null {
  if (!implied || implied === current) return null
  if (TERMINAL.includes(current)) return null
  if (implied === "REJECTED") return "REJECTED"
  return STATUS_RANK[implied] > STATUS_RANK[current] ? implied : null
}
