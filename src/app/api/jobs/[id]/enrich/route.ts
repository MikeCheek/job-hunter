import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getAiService } from "@/lib/ai"
import { finishJobText, isDescriptionThin, isTextUnfinished, readAd, saveAdReading } from "@/lib/services/job-enrichment"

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

    const verify = req.nextUrl.searchParams.get("verify") === "1"
    if (verify && !job.sourceUrl) {
      return NextResponse.json({ error: "This job has no source link to check." }, { status: 422 })
    }
    if (verify || isDescriptionThin(job.description)) {
      const result = await readAd(job.sourceUrl, `[enrich:${id}]`)
      job = await saveAdReading(job, result)
      if (verify) return NextResponse.json({
        checked: Boolean(result.checkedAt),
        problem: result.checkedAt ? null : result.problem ?? "The original listing could not be verified.",
      })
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
