import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; stepId: string }> }
) {
  try {
    const { id, stepId } = await params
    const body = await req.json()

    const existing = await db.applicationStep.findFirst({
      where: { applicationId: id, stepId },
    })

    if (!existing) {
      return NextResponse.json({ error: "Application step not found" }, { status: 404 })
    }

    const applicationStep = await db.applicationStep.update({
      where: { id: existing.id },
      data: {
        ...(body.status !== undefined && { status: body.status }),
        ...(body.notes !== undefined && { notes: body.notes }),
        ...(body.scheduledDate !== undefined && {
          scheduledDate: body.scheduledDate ? new Date(body.scheduledDate) : null,
        }),
        ...(body.completedDate !== undefined && {
          completedDate: body.completedDate ? new Date(body.completedDate) : null,
        }),
        ...(body.interviewer !== undefined && { interviewer: body.interviewer }),
      },
      include: { step: true },
    })

    return NextResponse.json(applicationStep)
  } catch (error) {
    return NextResponse.json({ error: "Failed to update step" }, { status: 400 })
  }
}
