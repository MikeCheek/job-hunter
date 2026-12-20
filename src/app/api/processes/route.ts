import { NextResponse } from "next/server"
import { db } from "@/lib/db"

const STALE_THRESHOLD_MS = 30 * 60 * 1000 // 30 minutes

async function reconcileStale() {
  const cutoff = new Date(Date.now() - STALE_THRESHOLD_MS)
  await db.processLog.updateMany({
    where: { status: "running", startedAt: { lt: cutoff } },
    data: { status: "failed", completedAt: new Date(), errorMessage: "Interrupted — likely by a server restart" },
  })
  // Keep history bounded: finished processes older than 30 days are dropped.
  await db.processLog.deleteMany({
    where: { status: { in: ["completed", "failed"] }, completedAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
  })
}

export async function GET() {
  try {
    await reconcileStale()
    const [active, recent] = await Promise.all([
      db.processLog.findMany({
        where: { status: "running" },
        orderBy: { startedAt: "desc" },
      }),
      db.processLog.findMany({
        where: { status: { in: ["completed", "failed"] } },
        orderBy: { completedAt: "desc" },
        take: 20,
      }),
    ])
    return NextResponse.json({ active, recent })
  } catch {
    return NextResponse.json({ active: [], recent: [] })
  }
}
