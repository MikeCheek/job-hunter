import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { AiService } from "@/lib/ai"
import { enrichJobDescription, isDescriptionThin } from "@/lib/services/job-enrichment"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const job = await db.job.findUnique({ where: { id } })
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    if (!isDescriptionThin(job.description)) {
      return NextResponse.json(job)
    }

    const settings = await db.userSettings.findFirst()
    const hasAi = Boolean(
      settings && (process.env.OPENROUTER_API_KEY || settings.defaultAiProvider === "ollama")
    )
    let aiService: AiService | null = null
    if (hasAi) {
      try {
        aiService = new AiService(settings!)
      } catch {
        aiService = null
      }
    }

    const result = await enrichJobDescription(job.sourceUrl, job.description, aiService, `[enrich:${id}]`)
    if (!result.enriched) {
      return NextResponse.json(job)
    }

    const updated = await db.job.update({
      where: { id },
      data: {
        description: result.description,
        requirements: result.requirements ?? job.requirements,
        responsibilities: result.responsibilities ?? job.responsibilities,
        salaryMin: result.salaryMin ?? undefined,
        salaryMax: result.salaryMax ?? undefined,
        jobType: result.jobType ?? undefined,
        seniorityLevel: result.seniorityLevel ?? undefined,
        remote: result.remote ?? undefined,
        originalLanguage: result.originalLanguage ?? undefined,
        originalDescription: result.originalDescription ?? undefined,
      },
    })

    return NextResponse.json(updated)
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to enrich job"
    console.error("Job enrichment failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
