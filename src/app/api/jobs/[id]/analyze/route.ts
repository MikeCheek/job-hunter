import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { AiService } from "@/lib/ai"
import { enrichJobDescription, isDescriptionThin } from "@/lib/services/job-enrichment"
import type { Job } from "@prisma/client"

async function tryEnrichJob(job: Job, aiService: AiService | null): Promise<Job> {
  if (!isDescriptionThin(job.description)) {
    console.log(`[analyze:${job.id}] Description already sufficient (${job.description?.length ?? 0} chars), skipping enrichment`)
    return job
  }

  console.log(`[analyze:${job.id}] Description is thin (${job.description?.length ?? 0} chars), fetching ${job.sourceUrl}`)
  const result = await enrichJobDescription(job.sourceUrl, job.description, aiService, `[analyze:${job.id}]`)

  if (!result.enriched) return job

  return db.job.update({
    where: { id: job.id },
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
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    let job = await db.job.findUnique({ where: { id } })
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    const profile = await db.profile.findFirst({
      include: { skills: true, experiences: true, education: true, projects: true, certifications: true },
    })
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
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

    job = await tryEnrichJob(job, aiService)

    if (!hasAi) {
      console.log(
        `[analyze:${id}] No AI provider configured — defaultAiProvider=${settings?.defaultAiProvider ?? "none"}, OPENROUTER_API_KEY set=${Boolean(process.env.OPENROUTER_API_KEY)}`
      )
      return NextResponse.json(
        { error: "No AI provider configured. Select a provider in Settings, and make sure OPENROUTER_API_KEY is set in the environment (or Ollama is reachable)." },
        { status: 400 }
      )
    }

    let analysis

    try {
      analysis = await aiService!.analyzeJobFit(job, profile, { temperature: settings?.temperature ?? 0.3 })
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI analysis failed"
      return NextResponse.json({ error: message }, { status: 400 })
    }

    const saved = await db.jobAnalysis.upsert({
      where: { jobId: id },
      create: {
        jobId: id,
        matchScore: analysis.matchScore,
        skillMatch: analysis.skillMatch,
        skillGap: analysis.skillGap,
        experienceMatch: analysis.experienceMatch,
        educationMatch: analysis.educationMatch,
        summary: analysis.summary,
        recommendation: analysis.recommendation,
        suggestedCvFocus: analysis.suggestedCvFocus,
        salaryEstimate: analysis.salaryEstimate,
      },
      update: {
        matchScore: analysis.matchScore,
        skillMatch: analysis.skillMatch,
        skillGap: analysis.skillGap,
        experienceMatch: analysis.experienceMatch,
        educationMatch: analysis.educationMatch,
        summary: analysis.summary,
        recommendation: analysis.recommendation,
        suggestedCvFocus: analysis.suggestedCvFocus,
        salaryEstimate: analysis.salaryEstimate,
      },
    })

    return NextResponse.json({ ...saved, job })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to analyze job"
    console.error("Job analysis failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
