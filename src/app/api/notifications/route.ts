import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

const MAX_STORED = 50

export async function GET() {
  try {
    const notifications = await db.notification.findMany({
      orderBy: { createdAt: "desc" },
      take: MAX_STORED,
    })
    return NextResponse.json(notifications)
  } catch {
    return NextResponse.json([])
  }
}

export async function POST(req: NextRequest) {
  try {
    const { type, message } = await req.json()
    if (!message || typeof message !== "string") {
      return NextResponse.json({ error: "message is required" }, { status: 400 })
    }
    const notification = await db.notification.create({
      data: { type: type || "message", message },
    })

    // Keep the table small — trim anything beyond the most recent
    // MAX_STORED rather than growing indefinitely.
    const count = await db.notification.count()
    if (count > MAX_STORED) {
      const excess = await db.notification.findMany({
        orderBy: { createdAt: "asc" },
        take: count - MAX_STORED,
        select: { id: true },
      })
      await db.notification.deleteMany({ where: { id: { in: excess.map((n) => n.id) } } })
    }

    return NextResponse.json(notification)
  } catch {
    return NextResponse.json({ error: "Failed to save notification" }, { status: 500 })
  }
}
