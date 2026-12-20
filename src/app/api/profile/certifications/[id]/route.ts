import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Certification, Prisma } from "@prisma/client"

function serializeCertification(cert: Certification) {
  return {
    ...cert,
    date: cert.date ? new Date(cert.date).toISOString() : null,
    expiryDate: cert.expiryDate ? new Date(cert.expiryDate).toISOString() : null,
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await req.json()

    const data: Prisma.CertificationUpdateInput = {}
    if (body.name !== undefined) data.name = body.name
    if (body.issuer !== undefined) data.issuer = body.issuer || null
    if (body.date !== undefined) data.date = body.date ? new Date(body.date) : null
    if (body.url !== undefined) data.url = body.url || null
    if (body.expiryDate !== undefined) data.expiryDate = body.expiryDate ? new Date(body.expiryDate) : null

    const certification = await db.certification.update({
      where: { id },
      data,
    })

    return NextResponse.json(serializeCertification(certification))
  } catch {
    return NextResponse.json({ error: "Failed to update certification" }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    await db.certification.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete certification" }, { status: 500 })
  }
}
