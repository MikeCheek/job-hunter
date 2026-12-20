import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Experience, Prisma } from "@prisma/client"

function serializeExperience(exp: Experience) {
  return {
    ...exp,
    startDate: exp.startDate ? new Date(exp.startDate).toISOString() : null,
    endDate: exp.endDate ? new Date(exp.endDate).toISOString() : null,
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const data: Prisma.ExperienceUpdateInput = {}
    if (body.company !== undefined) data.company = body.company
    if (body.position !== undefined) data.position = body.position
    if (body.location !== undefined) data.location = body.location || null
    if (body.startDate !== undefined) data.startDate = new Date(body.startDate)
    if (body.endDate !== undefined) data.endDate = body.endDate ? new Date(body.endDate) : null
    if (body.current !== undefined) data.current = body.current
    if (body.description !== undefined) data.description = body.description || null
    if (body.achievements !== undefined) data.achievements = body.achievements

    const experience = await db.experience.update({
      where: { id },
      data,
    })

    return NextResponse.json(serializeExperience(experience))
  } catch {
    return NextResponse.json({ error: "Failed to update experience" }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await db.experience.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete experience" }, { status: 500 })
  }
}
