import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const source = await db.jobSource.findUnique({ where: { id } })
    if (!source) {
      return NextResponse.json({ error: "Job source not found" }, { status: 404 })
    }

    const jobs = await db.job.findMany({
      where: { jobSourceId: id },
      include: { analysis: true },
      orderBy: { title: "asc" },
    })

    return NextResponse.json({ source, jobs })
  } catch {
    return NextResponse.json({ error: "Failed to fetch jobs for this source" }, { status: 500 })
  }
}
