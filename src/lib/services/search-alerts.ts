import { db } from "@/lib/db"
import { formatSalary } from "@/lib/salary"
import { checkFollowUps } from "@/lib/services/follow-ups"
import { notify, sendMail } from "@/lib/services/notify"
import { runSavedSearch } from "@/lib/services/saved-searches"

// Settings → Job alerts: runs the saved searches once a day or once a week and
// reports the jobs that weren't there before, in the app's notifications and by
// email when a mail server is configured.

const CHECK_INTERVAL_MS = 10 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_LISTED = 15

export function isDue(lastRunAt: Date | null, frequency: string, now = Date.now()): boolean {
  if (!lastRunAt) return true
  const interval = frequency === "weekly" ? 7 * DAY_MS : DAY_MS
  // Ten minutes of slack, or a daily run would drift later every day.
  return now - lastRunAt.getTime() >= interval - CHECK_INTERVAL_MS
}

interface AlertJob {
  title: string
  company: string
  location: string | null
  sourceUrl: string | null
  salaryMin: number | null
  salaryMax: number | null
  currency: string | null
  salaryPeriod: string | null
  analysis: { matchScore: number } | null
}

export function alertText(searchName: string, jobs: AlertJob[]): { subject: string; text: string } {
  const count = `${jobs.length} new job${jobs.length === 1 ? "" : "s"}`
  const lines = jobs.slice(0, MAX_LISTED).map((job) => {
    const details = [job.location, formatSalary(job), job.analysis ? `${Math.round(job.analysis.matchScore)}% match` : null]
    return [`${job.title} — ${job.company}`, details.filter(Boolean).join(" · "), job.sourceUrl].filter(Boolean).join("\n")
  })
  if (jobs.length > MAX_LISTED) lines.push(`…and ${jobs.length - MAX_LISTED} more in the app.`)
  return {
    // A line break in a search name must not add mail headers.
    subject: `${count} for "${searchName.replace(/\s+/g, " ")}"`,
    text: lines.join("\n\n"),
  }
}

let running = false

// One search at a time: they share the job boards' limits and the local model.
export async function checkAlerts(): Promise<void> {
  if (running) return
  running = true
  try {
    const settings = await db.userSettings.findFirst()
    if (!settings?.emailAlerts) return
    for (const search of await db.savedSearch.findMany({ orderBy: { createdAt: "asc" } })) {
      if (!isDue(search.lastRunAt, settings.alertFrequency)) continue
      try {
        const { done } = await runSavedSearch(search, true)
        const newIds = await done
        const jobs = await db.job.findMany({
          where: { id: { in: newIds }, hidden: false },
          include: { analysis: { select: { matchScore: true } } },
        })
        // Jobs that weren't analyzed are reported too: nothing says they don't fit.
        const matching = jobs
          .filter((job) => !job.analysis || job.analysis.matchScore >= settings.minMatchScore)
          .sort((a, b) => (b.analysis?.matchScore ?? -1) - (a.analysis?.matchScore ?? -1))
        if (matching.length === 0) continue
        const { subject, text } = alertText(search.name, matching)
        await notify("info", subject)
        await sendMail(subject, text).catch((err) =>
          notify("error", `The alert for "${search.name}" couldn't be emailed: ${err instanceof Error ? err.message : err}`)
        )
      } catch (err) {
        await notify("error", `The automatic search "${search.name}" failed: ${err instanceof Error ? err.message : err}`)
      }
    }
  } finally {
    running = false
  }
}

const globalState = globalThis as unknown as { searchAlertTimer?: NodeJS.Timeout }

export function startAlertScheduler(): void {
  if (globalState.searchAlertTimer) return
  const check = async () => {
    await checkFollowUps().catch((err) => console.error("[alerts] Follow-up check failed:", err))
    await checkAlerts().catch((err) => console.error("[alerts] Check failed:", err))
  }
  globalState.searchAlertTimer = setInterval(check, CHECK_INTERVAL_MS)
  globalState.searchAlertTimer.unref?.()
  setTimeout(check, 60_000).unref?.()
}
