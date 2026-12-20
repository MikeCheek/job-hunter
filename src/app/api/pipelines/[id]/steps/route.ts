import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    if (!body.name) {
      return NextResponse.json({ error: "Step name is required" }, { status: 400 })
    }

    const existing = await db.recruitmentPipeline.findUnique({
      where: { id },
      include: { steps: true },
    })
    if (!existing) {
      return NextResponse.json({ error: "Pipeline not found" }, { status: 404 })
    }

    const maxOrder = existing.steps.reduce((max, s) => Math.max(max, s.order), -1)

    const step = await db.recruitmentStep.create({
      data: {
        pipelineId: id,
        name: body.name,
        order: body.order ?? maxOrder + 1,
        color: body.color,
      },
    })

    return NextResponse.json(step)
  } catch {
    return NextResponse.json({ error: "Failed to add step" }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    if (!body.steps || !Array.isArray(body.steps)) {
      return NextResponse.json({ error: "Steps array is required" }, { status: 400 })
    }

    // Scoped to this pipeline's steps and applied atomically.
    await db.$transaction(
      body.steps.map((s: { id: string; order: number }) =>
        db.recruitmentStep.updateMany({ where: { id: s.id, pipelineId: id }, data: { order: s.order } })
      )
    )

    const pipeline = await db.recruitmentPipeline.findUnique({
      where: { id },
      include: { steps: { orderBy: { order: "asc" } } },
    })

    return NextResponse.json(pipeline)
  } catch {
    return NextResponse.json({ error: "Failed to reorder steps" }, { status: 500 })
  }
}
