import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET() {
  try {
    const pipelines = await db.recruitmentPipeline.findMany({
      include: {
        steps: { orderBy: { order: "asc" } },
        _count: { select: { applications: true } },
      },
      orderBy: { createdAt: "asc" },
    })
    return NextResponse.json(pipelines)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch pipelines" }, { status: 400 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    if (!body.name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 })
    }

    if (body.isDefault) {
      await db.recruitmentPipeline.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      })
    }

    const pipeline = await db.recruitmentPipeline.create({
      data: {
        name: body.name,
        isDefault: body.isDefault || false,
        steps: body.steps
          ? {
              create: body.steps.map((s: { name: string; color?: string }, i: number) => ({
                name: s.name,
                order: i,
                color: s.color,
              })),
            }
          : undefined,
      },
      include: {
        steps: { orderBy: { order: "asc" } },
      },
    })

    return NextResponse.json(pipeline)
  } catch (error) {
    return NextResponse.json({ error: "Failed to create pipeline" }, { status: 400 })
  }
}
