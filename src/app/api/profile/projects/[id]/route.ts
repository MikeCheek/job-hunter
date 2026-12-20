import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Prisma } from "@prisma/client"

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const data: Prisma.ProjectUpdateInput = {}
    if (body.name !== undefined) data.name = body.name
    if (body.description !== undefined) data.description = body.description || null
    if (body.url !== undefined) data.url = body.url || null
    if (body.repoUrl !== undefined) data.repoUrl = body.repoUrl || null
    if (body.technologies !== undefined) data.technologies = body.technologies
    if (body.highlights !== undefined) data.highlights = body.highlights
    if (body.source !== undefined) data.source = body.source || null
    if (body.groupName !== undefined) data.groupName = body.groupName || null

    const project = await db.project.update({
      where: { id },
      data,
    })

    return NextResponse.json(project)
  } catch {
    return NextResponse.json({ error: "Failed to update project" }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await db.project.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete project" }, { status: 500 })
  }
}
