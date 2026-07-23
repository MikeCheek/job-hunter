import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { reconcileStaleTasks } from "@/lib/services/research-task"

export async function GET(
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
    return NextResponse.json(task)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch task" }, { status: 400 })
  }
}
