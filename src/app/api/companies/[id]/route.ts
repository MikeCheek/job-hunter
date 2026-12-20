import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const company = await db.company.findUnique({
      where: { id },
      include: { jobs: { orderBy: { createdAt: "desc" } } },
    })

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 })
    }

    return NextResponse.json(company)
  } catch (error) {
    console.error("[COMPANY_GET]", error)
    return NextResponse.json(
      { error: "Failed to fetch company" },
      { status: 500 }
    )
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()
    const { name, website, careerPageUrl, logoUrl, industry, location, size, description, notes, isFavourite, seenJobIds } = body

    // Marks discovered career-page jobs as seen ("all" or a list of ids).
    if (seenJobIds === "all" || Array.isArray(seenJobIds)) {
      await db.companyJob.updateMany({
        where: { companyId: id, ...(Array.isArray(seenJobIds) && { id: { in: seenJobIds.filter((v: unknown) => typeof v === "string") } }) },
        data: { isNew: false },
      })
    }

    const company = await db.company.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(website !== undefined && { website }),
        ...(careerPageUrl !== undefined && { careerPageUrl }),
        ...(logoUrl !== undefined && { logoUrl }),
        ...(industry !== undefined && { industry }),
        ...(location !== undefined && { location }),
        ...(size !== undefined && { size }),
        ...(description !== undefined && { description }),
        ...(notes !== undefined && { notes }),
        ...(isFavourite !== undefined && { isFavourite }),
      },
      include: { _count: { select: { jobs: true } } },
    })

    return NextResponse.json(company)
  } catch (error) {
    console.error("[COMPANY_PUT]", error)
    return NextResponse.json(
      { error: "Failed to update company" },
      { status: 500 }
    )
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await db.company.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[COMPANY_DELETE]", error)
    return NextResponse.json(
      { error: "Failed to delete company" },
      { status: 500 }
    )
  }
}
