import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getAiService } from "@/lib/ai"
import { enrichmentUpdate, finishJobText, isDescriptionThin, isTextUnfinished, readAd } from "@/lib/services/job-enrichment"

// Completes a job's text: reads the ad if it's missing, then translates or
// cleans it up. The job's page calls this when it's opened.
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

    if (isDescriptionThin(job.description)) {
      const result = await readAd(job.sourceUrl, `[enrich:${id}]`)
      if (result.enriched) job = await db.job.update({ where: { id }, data: enrichmentUpdate(result) })
    }
    if (!isTextUnfinished(job)) return NextResponse.json(job)

    const { ai, reason } = await getAiService()
    if (!ai) return NextResponse.json({ error: reason }, { status: 400 })
    return NextResponse.json(await finishJobText(job, ai))
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to enrich job"
    console.error("Job enrichment failed:", error)
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
