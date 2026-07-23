import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { reconcileStaleTasks, isTaskStale } from "@/lib/services/research-task"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await reconcileStaleTasks()

    const task = await db.researchTask.findUnique({ where: { id } })
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 })
    }

    if (task.status !== "running") {
      // If reconcileStaleTasks() just resolved this task as stale/failed,
      // that's a legitimate, informative outcome for a cancel request —
      // return the current state instead of a generic error, since from
      // the user's perspective this is exactly what they wanted (it's no
      // longer stuck).
      return NextResponse.json(task)
    }

    if (isTaskStale(task)) {
      // Live-looking by status, but hasn't heartbeated recently enough to
      // trust — no process will ever observe cancelRequested for this one,
      // so cancel it directly rather than setting a flag nothing will read.
      const updated = await db.researchTask.update({
        where: { id },
        data: { status: "cancelled" },
      })
      return NextResponse.json(updated)
    }

    // Genuinely live — the runner itself flips status to "cancelled" once
    // it observes this flag between jobs. This just requests it, doesn't
    // force-stop in-flight work immediately.
    const updated = await db.researchTask.update({
      where: { id },
      data: { cancelRequested: true },
    })

    return NextResponse.json(updated)
  } catch (error) {
    return NextResponse.json({ error: "Failed to cancel task" }, { status: 400 })
  }
}
