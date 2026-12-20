import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { runResearchTask } from "@/lib/services/research-task"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const keywords: string[] = body.keywords || []
    const locations: string[] = body.locations || []
    const sources: string[] = body.sources && body.sources.length > 0 ? body.sources : ["linkedin"]
    const autoFetchDetails: boolean = body.autoFetchDetails ?? true
    const autoAnalyze: boolean = body.autoAnalyze ?? true

    if (keywords.length === 0) {
      return NextResponse.json({ error: "Keywords array is required" }, { status: 400 })
    }

    const seniorityLevel: string | null = typeof body.seniorityLevel === "string" && body.seniorityLevel ? body.seniorityLevel : null
    const jobType: string | null = typeof body.jobType === "string" && body.jobType ? body.jobType : null
    const thorough = body.thorough === true
    const remote: boolean | null = typeof body.remote === "boolean" ? body.remote : null

    const task = await db.researchTask.create({
      data: {
        status: "running",
        keywords,
        locations,
        sources,
        prompt: body.prompt || null,
        seniorityLevel,
        jobType,
        remote,
        autoFetchDetails,
        autoAnalyze,
        thorough,
      },
    })

    // Deliberately not awaited — this keeps running on the server after
    // the response below is sent, independent of the request that
    // started it. The frontend polls /api/research-tasks/[id] for
    // progress instead of waiting on this HTTP call.
    runResearchTask(task.id, { keywords, locations, sources, autoFetchDetails, autoAnalyze, seniorityLevel, jobType, remote, thorough }).catch((err) => {
      console.error(`[research-task:${task.id}] Unhandled error:`, err)
    })

    return NextResponse.json({ taskId: task.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to start search"
    console.error("Failed to start research task:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
