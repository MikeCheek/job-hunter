import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

function serializeCertification(cert: any) {
  return {
    ...cert,
    date: cert.date ? new Date(cert.date).toISOString() : null,
    expiryDate: cert.expiryDate ? new Date(cert.expiryDate).toISOString() : null,
  }
}

export async function GET() {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const certifications = await db.certification.findMany({
      where: { profileId: profile.id },
    })

    return NextResponse.json(certifications.map(serializeCertification))
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch certifications" }, { status: 400 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const body = await req.json()
    const certification = await db.certification.create({
      data: {
        name: body.name,
        issuer: body.issuer || null,
        date: body.date ? new Date(body.date) : null,
        url: body.url || null,
        expiryDate: body.expiryDate ? new Date(body.expiryDate) : null,
        profileId: profile.id,
      },
    })

    return NextResponse.json(serializeCertification(certification))
  } catch (error) {
    return NextResponse.json({ error: "Failed to create certification" }, { status: 400 })
  }
}
