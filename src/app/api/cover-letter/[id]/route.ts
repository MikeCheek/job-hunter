import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const clVersion = await db.coverLetterVersion.findUnique({
      where: { id },
      include: { template: true },
    })

    if (!clVersion) {
      return NextResponse.json({ error: "Cover letter version not found" }, { status: 404 })
    }

    return NextResponse.json(clVersion)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch cover letter version" }, { status: 400 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const existing = await db.coverLetterVersion.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Cover letter version not found" }, { status: 404 })
    }

    const clVersion = await db.coverLetterVersion.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        ...(body.latexCode !== undefined && { latexCode: body.latexCode }),
        ...(body.pdfPath !== undefined && { pdfPath: body.pdfPath }),
        ...(body.aiNotes !== undefined && { aiNotes: body.aiNotes }),
        ...(body.templateId !== undefined && { templateId: body.templateId }),
      },
      include: { template: true },
    })

    return NextResponse.json(clVersion)
  } catch (error) {
    return NextResponse.json({ error: "Failed to update cover letter version" }, { status: 400 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const existing = await db.coverLetterVersion.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Cover letter version not found" }, { status: 404 })
    }

    await db.coverLetterVersion.delete({ where: { id } })

    return NextResponse.json({ success: true })
  } catch (error) {
    return NextResponse.json({ error: "Failed to delete cover letter version" }, { status: 400 })
  }
}
