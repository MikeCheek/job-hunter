import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const pipeline = await db.recruitmentPipeline.findUnique({
      where: { id },
      include: {
        steps: { orderBy: { order: "asc" } },
        _count: { select: { applications: true } },
      },
    })

    if (!pipeline) {
      return NextResponse.json({ error: "Pipeline not found" }, { status: 404 })
    }

    return NextResponse.json(pipeline)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch pipeline" }, { status: 400 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const existing = await db.recruitmentPipeline.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Pipeline not found" }, { status: 404 })
    }

    if (body.isDefault) {
      await db.recruitmentPipeline.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      })
    }

    const pipeline = await db.recruitmentPipeline.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.isDefault !== undefined && { isDefault: body.isDefault }),
      },
      include: {
        steps: { orderBy: { order: "asc" } },
      },
    })

    return NextResponse.json(pipeline)
  } catch (error) {
    return NextResponse.json({ error: "Failed to update pipeline" }, { status: 400 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const existing = await db.recruitmentPipeline.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Pipeline not found" }, { status: 404 })
    }

    await db.recruitmentPipeline.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: "Failed to delete pipeline" }, { status: 400 })
  }
}
