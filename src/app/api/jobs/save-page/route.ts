import { createHash } from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getAiService } from "@/lib/ai"
import { db } from "@/lib/db"
import { savePage } from "@/lib/services/save-page"

const bodySchema = z.object({
  url: z.string().url().regex(/^https?:/i),
  html: z.string().min(1).max(5_000_000),
  pageTitle: z.string().max(500).optional(),
  selection: z.string().max(200_000).optional(),
  title: z.string().max(300).optional(),
  company: z.string().max(300).optional(),
})

// Part of the button itself. Any website can open the save page with made-up
// contents; only the person's own button knows this, and saves without asking.
export async function GET() {
  const profile = await db.profile.findFirst({ select: { id: true } })
  return NextResponse.json({
    key: profile ? createHash("sha256").update(`save-button:${profile.id}`).digest("hex").slice(0, 32) : null,
  })
}

export async function POST(req: NextRequest) {
  const body = bodySchema.safeParse(await req.json().catch(() => null))
  if (!body.success) {
    return NextResponse.json({ error: "The page couldn't be read. Press the button again on the job's page." }, { status: 400 })
  }
  try {
    const { ai, reason } = await getAiService()
    const result = await savePage(body.data, ai, reason)
    if ("missing" in result) return NextResponse.json({ error: result.missing.reason, ...result.missing }, { status: 422 })
    const hasScore = Boolean(await db.jobAnalysis.findUnique({ where: { jobId: result.job.id }, select: { id: true } }))
    return NextResponse.json({ ...result, hasScore })
  } catch (error) {
    console.error("Failed to save a page:", error)
    return NextResponse.json({ error: "The job couldn't be saved" }, { status: 500 })
  }
}
