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
        job: {
          include: { analysis: true },
        },
        cvVersion: true,
        coverLetterVersion: true,
      },
    })

    if (!application) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 })
    }

    return NextResponse.json(application)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch application" }, { status: 400 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const existing = await db.application.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 })
    }

    const application = await db.application.update({
      where: { id },
      data: {
        ...(body.status !== undefined && { status: body.status }),
        ...(body.notes !== undefined && { notes: body.notes }),
        ...(body.cvVersionId !== undefined && { cvVersionId: body.cvVersionId || null }),
        ...(body.coverLetterVersionId !== undefined && {
          coverLetterVersionId: body.coverLetterVersionId || null,
        }),
        ...(body.appliedDate !== undefined && {
          appliedDate: body.appliedDate ? new Date(body.appliedDate) : null,
        }),
        ...(body.followUpDate !== undefined && {
          followUpDate: body.followUpDate ? new Date(body.followUpDate) : null,
        }),
        ...(body.interviewer !== undefined && { interviewer: body.interviewer }),
        ...(body.interviewDate !== undefined && {
          interviewDate: body.interviewDate ? new Date(body.interviewDate) : null,
        }),
      },
      include: {
        job: { include: { analysis: true } },
        cvVersion: true,
        coverLetterVersion: true,
      },
    })

    return NextResponse.json(application)
  } catch (error) {
    return NextResponse.json({ error: "Failed to update application" }, { status: 400 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const existing = await db.application.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 })
    }

    await db.application.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: "Failed to delete application" }, { status: 400 })
  }
}
