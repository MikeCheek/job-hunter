import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Education, Prisma } from "@prisma/client"

function serializeEducation(edu: Education) {
  return {
    ...edu,
    startDate: edu.startDate ? new Date(edu.startDate).toISOString() : null,
    endDate: edu.endDate ? new Date(edu.endDate).toISOString() : null,
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const data: Prisma.EducationUpdateInput = {}
    if (body.institution !== undefined) data.institution = body.institution
    if (body.degree !== undefined) data.degree = body.degree
    if (body.field !== undefined) data.field = body.field || null
    if (body.startDate !== undefined) data.startDate = new Date(body.startDate)
    if (body.endDate !== undefined) data.endDate = body.endDate ? new Date(body.endDate) : null
    if (body.gpa !== undefined) data.gpa = body.gpa !== null && body.gpa !== "" ? Number(body.gpa) : null
    if (body.description !== undefined) data.description = body.description || null

    const education = await db.education.update({
      where: { id },
      data,
    })

    return NextResponse.json(serializeEducation(education))
  } catch {
    return NextResponse.json({ error: "Failed to update education" }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await db.education.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete education" }, { status: 500 })
  }
}
