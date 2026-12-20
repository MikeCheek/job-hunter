import { toast as sonnerToast, type ExternalToast } from "sonner"

export interface ToastHistoryEntry {
  id: string
  type: "success" | "error" | "info" | "warning" | "message"
  message: string
  timestamp: number
}

const MAX_HISTORY = 50
let history: ToastHistoryEntry[] = []
const listeners = new Set<(history: ToastHistoryEntry[]) => void>()

function record(type: ToastHistoryEntry["type"], message: string) {
  const entry: ToastHistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    message,
    timestamp: Date.now(),
  }
  history = [entry, ...history].slice(0, MAX_HISTORY)
  for (const listener of listeners) listener(history)

  // Fire-and-forget persistence — the in-memory history above is what
  // actually drives the UI instantly; this just makes sure it survives a
  // page reload. Never awaited, never allowed to affect the toast itself.
  fetch("/api/notifications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, message }),
  }).catch(() => {})
}

export function getToastHistory(): ToastHistoryEntry[] {
  return history
}

let hydrated = false

// Loads persisted history from the DB into the in-memory store — called
// once when the bell modal mounts. Guarded so it only ever runs once per
// page load; after that, the in-memory store (updated live by record())
// is the source of truth, and re-fetching would just re-merge the same
// data pointlessly on every remount.
export async function hydrateToastHistoryFromDb(): Promise<void> {
  if (hydrated) return
  hydrated = true
  try {
    const res = await fetch("/api/notifications")
    if (!res.ok) return
    const rows: Array<{ id: string; type: ToastHistoryEntry["type"]; message: string; createdAt: string }> =
      await res.json()
    const persisted: ToastHistoryEntry[] = rows.map((r) => ({
      id: r.id,
      type: r.type,
      message: r.message,
      timestamp: new Date(r.createdAt).getTime(),
    }))
    // Merge rather than replace — anything already recorded this session
    // (before hydration finished) should stay, deduped by id.
    const existingIds = new Set(history.map((h) => h.id))
    const merged = [...history, ...persisted.filter((p) => !existingIds.has(p.id))]
    merged.sort((a, b) => b.timestamp - a.timestamp)
    history = merged.slice(0, MAX_HISTORY)
    for (const listener of listeners) listener(history)
  } catch {
    // Not worth surfacing an error for background history hydration
  }
}

export function subscribeToToastHistory(listener: (history: ToastHistoryEntry[]) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function extractMessage(message: unknown): string {
  if (typeof message === "string") return message
  if (message && typeof message === "object" && "props" in message) {
    // sonner allows JSX content — fall back to a generic label rather
    // than trying to render/stringify arbitrary React nodes for history.
    return "Notification"
  }
  return String(message)
}

type ToastMessage = Parameters<typeof sonnerToast>[0]

// Same shape as sonner's toast object — every existing call site just
// needs its import changed from "sonner" to this module, nothing else.
export const toast = Object.assign(
  (message: unknown, options?: ExternalToast) => {
    record("message", extractMessage(message))
    return sonnerToast(message as ToastMessage, options)
  },
  {
    success: (message: unknown, options?: ExternalToast) => {
      record("success", extractMessage(message))
      return sonnerToast.success(message as ToastMessage, options)
    },
    error: (message: unknown, options?: ExternalToast) => {
      record("error", extractMessage(message))
      return sonnerToast.error(message as ToastMessage, options)
    },
    info: (message: unknown, options?: ExternalToast) => {
      record("info", extractMessage(message))
      return sonnerToast.info(message as ToastMessage, options)
    },
    warning: (message: unknown, options?: ExternalToast) => {
      record("warning", extractMessage(message))
      return sonnerToast.warning(message as ToastMessage, options)
    },
    // Passthroughs for anything not intercepted above (dismiss, loading,
    // promise, custom) — these don't represent a single completed
    // notification the same way, so they aren't recorded to history.
    dismiss: sonnerToast.dismiss,
    loading: sonnerToast.loading,
    promise: sonnerToast.promise,
    custom: sonnerToast.custom,
  }
)
