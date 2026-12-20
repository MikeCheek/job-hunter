import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { statusImpliedByStep, nextApplicationStatus } from "@/lib/services/application-status"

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
      include: { step: true, application: { select: { status: true, appliedDate: true } } },
    })

    // Keep the overall application status in step with pipeline progress
    // (e.g. completing an "Interview" step → INTERVIEW_COMPLETED).
    const implied = statusImpliedByStep(
      applicationStep.step.name,
      applicationStep.status,
      Boolean(applicationStep.scheduledDate)
    )
    const newStatus = nextApplicationStatus(applicationStep.application.status, implied)
    if (newStatus) {
      await db.application.update({
        where: { id },
        data: {
          status: newStatus,
          // Reaching any post-application stage implies it was sent.
          ...(!applicationStep.application.appliedDate && newStatus !== "REJECTED" && { appliedDate: new Date() }),
        },
      })
    }

    const { application, ...stepData } = applicationStep
    return NextResponse.json({ ...stepData, applicationStatus: newStatus ?? application.status })
  } catch {
    return NextResponse.json({ error: "Failed to update step" }, { status: 500 })
  }
}
