import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { runSavedSearch } from "@/lib/services/saved-searches"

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

    const { taskId, done } = await runSavedSearch(saved)
    done.catch((err) => console.error(`[research-task:${taskId}] Failed:`, err))

    return NextResponse.json({ taskId })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to run saved search"
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
