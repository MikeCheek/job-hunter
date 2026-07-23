import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { reconcileStaleTasks } from "@/lib/services/research-task"

export async function GET(req: NextRequest) {
  try {
    await reconcileStaleTasks()

    const { searchParams } = new URL(req.url)
    const status = searchParams.get("status")

    const tasks = await db.researchTask.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
      take: 20,
    })

    return NextResponse.json(tasks)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch research tasks" }, { status: 400 })
  }
}
