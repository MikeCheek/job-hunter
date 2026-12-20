import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { encryptSecret } from "@/lib/secrets"
import { LOCAL_AI_PROVIDER } from "@/lib/ai/providers/local-ai-lab"
import { INDEED_DOMAIN_RE } from "@/lib/services/job-search/indeed"
import { DEFAULT_CV_RULES, DEFAULT_COVER_LETTER_RULES } from "@/lib/services/latex/rules"
import { mailConfig } from "@/lib/services/notify"
import { toPublicSettings, SECRET_FIELDS } from "@/lib/services/settings"

function str(value: unknown): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  return typeof value === "string" ? value.trim() || null : undefined
}

function strArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  return value.filter((v): v is string => typeof v === "string").map((v) => v.trim()).filter(Boolean)
}

function num(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== "number" || Number.isNaN(value)) return undefined
  return Math.min(max, Math.max(min, value))
}

// Builds a Prisma update payload from an untrusted request body, keeping
// only known fields with the right types.
function buildUpdate(body: Record<string, unknown>) {
  const provider = body.defaultAiProvider ?? body.aiProvider
  const data: Record<string, unknown> = {}

  if (provider === "openrouter" || provider === "ollama" || provider === LOCAL_AI_PROVIDER) data.defaultAiProvider = provider
  for (const key of ["openrouterModel", "ollamaBaseUrl", "ollamaModel", "localAiBaseUrl", "localAiModel", "kaggleUsername", "adzunaAppId"] as const) {
    const v = str(body[key])
    if (v !== undefined) data[key] = v
  }
  for (const key of SECRET_FIELDS) {
    const raw = body[key]
    if (raw === null) data[key] = null
    else if (typeof raw === "string" && raw.trim()) data[key] = encryptSecret(raw.trim())
  }
  const temperature = num(body.temperature, 0, 2)
  if (temperature !== undefined) data.temperature = temperature
  const minMatchScore = num(body.minMatchScore, 0, 100)
  if (minMatchScore !== undefined) data.minMatchScore = minMatchScore
  for (const key of ["defaultKeywords", "defaultLocations", "excludeKeywords", "cvRules", "coverLetterRules"] as const) {
    const v = strArray(body[key])
    if (v !== undefined) data[key] = v
  }
  if (typeof body.indeedDomain === "string" && INDEED_DOMAIN_RE.test(body.indeedDomain.trim().toLowerCase())) {
    data.indeedDomain = body.indeedDomain.trim().toLowerCase()
  }
  if (typeof body.emailAlerts === "boolean") data.emailAlerts = body.emailAlerts
  if (typeof body.followUpReminders === "boolean") data.followUpReminders = body.followUpReminders
  if (body.alertFrequency === "daily" || body.alertFrequency === "weekly") {
    data.alertFrequency = body.alertFrequency
  }
  return data
}

export async function GET() {
  try {
    const emailConfigured = mailConfig() !== null
    const settings = await db.userSettings.findFirst()
    if (settings) return NextResponse.json({ ...toPublicSettings(settings), emailConfigured })

    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({
        defaultAiProvider: "openrouter",
        openrouterModel: null,
        ollamaBaseUrl: null,
        ollamaModel: null,
        localAiBaseUrl: null,
        localAiModel: null,
        temperature: 0.7,
        defaultKeywords: [],
        defaultLocations: [],
        excludeKeywords: [],
        minMatchScore: 50,
        indeedDomain: "www.indeed.com",
        emailAlerts: false,
        alertFrequency: "daily",
        emailConfigured,
        githubToken: "",
        githubTokenSet: false,
        kaggleUsername: "",
        kaggleKey: "",
        kaggleKeySet: false,
        adzunaAppId: "",
        adzunaAppKey: "",
        adzunaAppKeySet: false,
        followUpReminders: true,
        cvRules: DEFAULT_CV_RULES,
        coverLetterRules: DEFAULT_COVER_LETTER_RULES,
      })
    }

    const created = await db.userSettings.create({ data: { profileId: profile.id } })
    return NextResponse.json({ ...toPublicSettings(created), emailConfigured })
  } catch (error) {
    console.error("Failed to fetch settings:", error)
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request body" }, { status: 400 })
    }
    const data = buildUpdate(body)

    const existing = await db.userSettings.findFirst()
    if (!existing) {
      const profile = await db.profile.findFirst()
      if (!profile) {
        return NextResponse.json({ error: "Profile not found. Create a profile first." }, { status: 404 })
      }
      const created = await db.userSettings.create({ data: { ...data, profileId: profile.id } })
      return NextResponse.json(toPublicSettings(created))
    }

    const updated = await db.userSettings.update({ where: { id: existing.id }, data })
    return NextResponse.json(toPublicSettings(updated))
  } catch (error) {
    console.error("Failed to update settings:", error)
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 })
  }
}
