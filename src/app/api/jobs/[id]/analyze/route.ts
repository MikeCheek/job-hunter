import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getAiService } from "@/lib/ai"
import { adEvidence, hasNoDescription, isDescriptionThin, readAd, saveAdReading, scoreJob } from "@/lib/services/job-enrichment"
import { startProcess, startStep, completeStep, failStep, completeProcess, failProcess } from "@/lib/process-tracker"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let processId: string | null = null
  try {
    const { id } = await params

    let job = await db.job.findUnique({ where: { id } })
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 })
    }

    const needsEnrichment = (job.textState === "snippet" || isDescriptionThin(job.description)) && Boolean(job.sourceUrl)
    const plannedSteps = needsEnrichment
      ? ["Fetch job details", "LLM match analysis", "Save results"]
      : ["LLM match analysis", "Save results"]
    processId = await startProcess("job-analysis", `Analyzing: ${job.title} at ${job.company}`, plannedSteps)

    const profile = await db.profile.findFirst({
      include: { skills: true, experiences: true, education: true, projects: true, certifications: true },
    })
    if (!profile) {
      await failProcess(processId, "Profile not found")
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const { ai, reason } = await getAiService()
    if (!ai) {
      await failProcess(processId, "No AI provider configured")
      return NextResponse.json({ error: reason }, { status: 400 })
    }

    let problem: string | undefined
    if (needsEnrichment) {
      await startStep(processId, "Fetch job details")
      const result = await readAd(job.sourceUrl, `[analyze:${id}]`)
      await completeStep(processId, "Fetch job details", result.enriched ? "Ad read" : "No new details found")
      job = await saveAdReading(job, result)
      problem = result.problem
    }

    if (job.closed) {
      const message = "This listing is closed."
      await failProcess(processId, message)
      return NextResponse.json({ error: message }, { status: 422 })
    }

    if (hasNoDescription(job.description)) {
      // A score made from the title alone would look like any other.
      const message = `This job has no description to compare with your profile. ${problem ?? "Add one by editing the job."}`
      await failStep(processId, "LLM match analysis", message)
      await failProcess(processId, message)
      return NextResponse.json({ error: message }, { status: 422 })
    }
    await startStep(processId, "LLM match analysis")
    const scoreEvidence = adEvidence(job)
    let analysis
    try {
      const result = await scoreJob(job, profile, ai)
      analysis = result.analysis
      if (result.text) job = await db.job.update({ where: { id }, data: result.text })
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI analysis failed"
      await failStep(processId, "LLM match analysis", message)
      await failProcess(processId, message)
      return NextResponse.json({ error: message }, { status: 502 })
    }
    await completeStep(processId, "LLM match analysis", `Match score: ${analysis.matchScore}`)

    await startStep(processId, "Save results")
    const data = {
      matchScore: analysis.matchScore,
      scoreEvidence,
      skillMatch: analysis.skillMatch,
      skillGap: analysis.skillGap,
      experienceMatch: analysis.experienceMatch,
      educationMatch: analysis.educationMatch,
      summary: analysis.summary,
      recommendation: analysis.recommendation,
      suggestedCvFocus: analysis.suggestedCvFocus,
      salaryEstimate: analysis.salaryEstimate,
    }
    const saved = await db.jobAnalysis.upsert({
      where: { jobId: id },
      create: { jobId: id, ...data },
      update: data,
    })
    await completeStep(processId, "Save results")
    await completeProcess(processId)

    return NextResponse.json({ ...saved, job })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to analyze job"
    console.error("Job analysis failed:", error)
    await failProcess(processId, message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
