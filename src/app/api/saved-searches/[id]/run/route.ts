import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { runResearchTask } from "@/lib/services/research-task"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const saved = await db.savedSearch.findUnique({ where: { id } })
    if (!saved) {
      return NextResponse.json({ error: "Saved search not found" }, { status: 404 })
    }

    const task = await db.researchTask.create({
      data: {
        status: "running",
        keywords: saved.keywords,
        locations: saved.locations,
        sources: saved.sources,
        prompt: saved.prompt,
        seniorityLevel: saved.seniorityLevel,
        jobType: saved.jobType,
        remote: saved.remote,
        autoFetchDetails: saved.autoFetchDetails,
        autoAnalyze: saved.autoAnalyze,
      },
    })

    await db.savedSearch.update({ where: { id }, data: { lastRunAt: new Date() } })

    runResearchTask(task.id, {
      keywords: saved.keywords,
      locations: saved.locations,
      sources: saved.sources,
      autoFetchDetails: saved.autoFetchDetails,
      autoAnalyze: saved.autoAnalyze,
    }).catch((err) => {
      console.error(`[research-task:${task.id}] Unhandled error:`, err)
    })

    return NextResponse.json({ taskId: task.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to run saved search"
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
