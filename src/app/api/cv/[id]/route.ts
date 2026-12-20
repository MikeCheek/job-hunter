import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { deletePdf } from "@/lib/services/pdf-storage"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const cvVersion = await db.cvVersion.findUnique({
      where: { id },
      include: { template: true },
    })

    if (!cvVersion) {
      return NextResponse.json({ error: "CV version not found" }, { status: 404 })
    }

    return NextResponse.json(cvVersion)
  } catch {
    return NextResponse.json({ error: "Failed to fetch CV version" }, { status: 500 })
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const existing = await db.cvVersion.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "CV version not found" }, { status: 404 })
    }

    if (body.latexCode !== undefined && body.latexCode !== existing.latexCode) {
      await deletePdf(existing.pdfPath)
    }

    const cvVersion = await db.cvVersion.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name }),
        // pdfPath is never accepted from the client. Changing the LaTeX makes
        // the compiled PDF stale, so it is dropped and recompiled on next save.
        ...(body.latexCode !== undefined && body.latexCode !== existing.latexCode && { latexCode: body.latexCode, pdfPath: null }),
        ...(body.aiNotes !== undefined && { aiNotes: body.aiNotes }),
        ...(body.templateId !== undefined && { templateId: body.templateId }),
      },
      include: { template: true },
    })

    return NextResponse.json(cvVersion)
  } catch {
    return NextResponse.json({ error: "Failed to update CV version" }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const existing = await db.cvVersion.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "CV version not found" }, { status: 404 })
    }

    await db.cvVersion.delete({ where: { id } })
    await deletePdf(existing.pdfPath)

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete CV version" }, { status: 500 })
  }
}
