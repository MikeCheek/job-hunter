import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const application = await db.application.findUnique({
      where: { id },
      include: {
        pipeline: {
          include: {
            steps: { orderBy: { order: "asc" } },
          },
        },
        applicationSteps: {
          include: { step: true },
          orderBy: { createdAt: "asc" },
        },
      },
    })

    if (!application) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 })
    }

    return NextResponse.json({
      pipeline: application.pipeline,
      applicationSteps: application.applicationSteps,
    })
  } catch {
    return NextResponse.json({ error: "Failed to fetch pipeline" }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    if (!body.pipelineId) {
      return NextResponse.json({ error: "Pipeline ID is required" }, { status: 400 })
    }

    const application = await db.application.findUnique({ where: { id } })
    if (!application) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 })
    }

    const pipeline = await db.recruitmentPipeline.findUnique({
      where: { id: body.pipelineId },
      include: { steps: { orderBy: { order: "asc" } } },
    })
    if (!pipeline) {
      return NextResponse.json({ error: "Pipeline not found" }, { status: 404 })
    }

    if (application.pipelineId === pipeline.id) {
      // Re-assigning the same pipeline would wipe all recorded progress.
      return NextResponse.json({ error: "This pipeline is already assigned" }, { status: 409 })
    }

    // All-or-nothing: without a transaction a failure halfway left the
    // application with its old steps deleted and no new ones.
    const [, , updated] = await db.$transaction([
      db.applicationStep.deleteMany({ where: { applicationId: id } }),
      db.applicationStep.createMany({
        data: pipeline.steps.map((step) => ({ applicationId: id, stepId: step.id, status: "PENDING" as const })),
      }),
      db.application.update({
        where: { id },
        data: { pipelineId: body.pipelineId },
        include: {
          pipeline: { include: { steps: { orderBy: { order: "asc" } } } },
          applicationSteps: { include: { step: true } },
        },
      }),
    ])

    return NextResponse.json(updated)
  } catch {
    return NextResponse.json({ error: "Failed to assign pipeline" }, { status: 500 })
  }
}
