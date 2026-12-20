import nodemailer from "nodemailer"
import { db } from "@/lib/db"

// How job alerts and reminders reach the person: in the app's notifications,
// and by email when a mail server is set up.

export function mailConfig(env: NodeJS.ProcessEnv = process.env) {
  const host = env.SMTP_HOST?.trim()
  if (!host) return null
  const port = parseInt(env.SMTP_PORT || "587", 10)
  return {
    transport: {
      host,
      port,
      secure: port === 465,
      ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" } } : {}),
      connectionTimeout: 20_000,
    },
    from: env.SMTP_FROM?.trim() || env.SMTP_USER || "job-finder@localhost",
    to: env.ALERT_EMAIL_TO?.trim() || null,
  }
}

export async function notify(type: "info" | "error", message: string) {
  await db.notification.create({ data: { type, message } })
}

export async function sendMail(subject: string, text: string): Promise<boolean> {
  const config = mailConfig()
  if (!config) return false
  const to = config.to ?? (await db.profile.findFirst({ select: { email: true } }))?.email
  if (!to) throw new Error("there is no address to send to: add your email in the profile or set ALERT_EMAIL_TO")
  await nodemailer.createTransport(config.transport).sendMail({ from: config.from, to, subject, text })
  return true
}
