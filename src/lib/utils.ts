import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
  }).format(new Date(date))
}

export function formatDateShort(date: Date | string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(date))
}

export function formatRelativeTime(date: Date | string): string {
  const now = new Date()
  const d = new Date(date)
  const diffMs = now.getTime() - d.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return "Today"
  if (diffDays === 1) return "Yesterday"
  if (diffDays < 7) return `${diffDays} days ago`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`
  return `${Math.floor(diffDays / 365)} years ago`
}

export function getScoreColor(score: number): string {
  if (score >= 80) return "text-green-600"
  if (score >= 60) return "text-yellow-600"
  if (score >= 40) return "text-orange-600"
  return "text-red-600"
}

export function getScoreBg(score: number): string {
  if (score >= 80) return "bg-green-100"
  if (score >= 60) return "bg-yellow-100"
  if (score >= 40) return "bg-orange-100"
  return "bg-red-100"
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    SAVED: "bg-gray-100 text-gray-800",
    REVIEWING: "bg-blue-100 text-blue-800",
    READY_TO_APPLY: "bg-purple-100 text-purple-800",
    APPLIED: "bg-indigo-100 text-indigo-800",
    INTERVIEW_SCHEDULED: "bg-cyan-100 text-cyan-800",
    INTERVIEW_COMPLETED: "bg-teal-100 text-teal-800",
    TECHNICAL_ASSESSMENT: "bg-amber-100 text-amber-800",
    OFFER_RECEIVED: "bg-green-100 text-green-800",
    NEGOTIATING: "bg-emerald-100 text-emerald-800",
    ACCEPTED: "bg-green-200 text-green-900",
    REJECTED: "bg-red-100 text-red-800",
    WITHDRAWN: "bg-gray-200 text-gray-700",
  }
  return colors[status] || "bg-gray-100 text-gray-800"
}

export function truncate(str: string, length: number): string {
  if (str.length <= length) return str
  return str.slice(0, length) + "..."
}

// Dice's coefficient on character bigrams — a simple, dependency-free way
// to catch near-duplicate titles/names ("Senior Software Engineer" vs
// "Software Engineer, Senior", "plant_guardian" vs "Plant Guardian")
// without needing exact string equality or a fuzzy-matching library.
// Returns 0 (no overlap) to 1 (identical after normalization).
export function stringSimilarity(a: string, b: string): number {
  const normalize = (s: string) =>
    s.toLowerCase().trim().replace(/[^\w\s]/g, "").replace(/\s+/g, " ")

  const na = normalize(a || "")
  const nb = normalize(b || "")
  if (!na || !nb) return 0
  if (na === nb) return 1

  const bigrams = (s: string) => {
    const set = new Set<string>()
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2))
    return set
  }

  const ba = bigrams(na)
  const bb = bigrams(nb)
  let intersection = 0
  for (const bg of ba) {
    if (bb.has(bg)) intersection++
  }
  return (2 * intersection) / (ba.size + bb.size)
}
