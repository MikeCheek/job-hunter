import type { ApplicationStatus } from "@prisma/client"
import { db } from "@/lib/db"
import { notify, sendMail } from "@/lib/services/notify"

// Reminds of an application's follow-up date, once, when the day comes: in the
// notifications, and by email when a mail server is set up.

export const CLOSED_STATUSES: ApplicationStatus[] = ["ACCEPTED", "REJECTED", "WITHDRAWN"]

// Dates are stored as midnight UTC. Nobody wants that email during the night.
const MORNING_MS = 7 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export function needsReminder(
  application: { followUpDate: Date | null; followUpRemindedAt: Date | null; status: ApplicationStatus },
  now = Date.now()
): boolean {
  const { followUpDate, followUpRemindedAt, status } = application
  if (!followUpDate || CLOSED_STATUSES.includes(status)) return false
  if (now < followUpDate.getTime() + MORNING_MS) return false
  // A later date set after a reminder counts as a new one.
  return !followUpRemindedAt || followUpRemindedAt < followUpDate
}

export function reminderText(
  applications: Array<{ followUpDate: Date | null; appliedDate: Date | null; job: { title: string; company: string; sourceUrl: string | null } }>,
  now = Date.now()
): { subject: string; text: string } {
  const name = ({ job }: (typeof applications)[number]) => `${job.title} at ${job.company}`.replace(/\s+/g, " ")
  const day = (date: Date) => date.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })
  return {
    subject:
      applications.length === 1 ? `Follow up today: ${name(applications[0])}` : `${applications.length} applications to follow up today`,
    text: applications
      .map((application) => {
        const { followUpDate, appliedDate, job } = application
        const late = followUpDate && now - followUpDate.getTime() >= DAY_MS ? `due ${day(followUpDate)}` : null
        const details = [appliedDate && `applied ${day(appliedDate)}`, late].filter(Boolean).join(" · ")
        return [name(application), details, job.sourceUrl].filter(Boolean).join("\n")
      })
      .join("\n\n"),
  }
}

export async function checkFollowUps(now = Date.now()): Promise<number> {
  const settings = await db.userSettings.findFirst({ select: { followUpReminders: true } })
  if (settings && !settings.followUpReminders) return 0
  const candidates = await db.application.findMany({
    where: { followUpDate: { lte: new Date(now) }, status: { notIn: CLOSED_STATUSES } },
    include: { job: { select: { title: true, company: true, sourceUrl: true } } },
    orderBy: { followUpDate: "asc" },
  })
  const due = candidates.filter((application) => needsReminder(application, now))
  if (due.length === 0) return 0

  // Marked first: if something below fails, no reminder is better than one
  // every ten minutes.
  await db.application.updateMany({ where: { id: { in: due.map((a) => a.id) } }, data: { followUpRemindedAt: new Date(now) } })
  for (const application of due) await notify("info", reminderText([application], now).subject)
  const { subject, text } = reminderText(due, now)
  await sendMail(subject, text).catch((err) =>
    notify("error", `The follow-up reminder couldn't be emailed: ${err instanceof Error ? err.message : err}`)
  )
  return due.length
}
