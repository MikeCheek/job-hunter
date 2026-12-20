import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Education } from "@prisma/client"

function serializeEducation(edu: Education) {
  return {
    ...edu,
    startDate: edu.startDate ? new Date(edu.startDate).toISOString() : null,
    endDate: edu.endDate ? new Date(edu.endDate).toISOString() : null,
  }
}

export async function GET() {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const education = await db.education.findMany({
      where: { profileId: profile.id },
    })

    return NextResponse.json(education.map(serializeEducation))
  } catch {
    return NextResponse.json({ error: "Failed to fetch education" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const body = await req.json()
    const education = await db.education.create({
      data: {
        institution: body.institution,
        degree: body.degree,
        field: body.field || null,
        startDate: new Date(body.startDate),
        endDate: body.endDate ? new Date(body.endDate) : null,
        gpa: body.gpa !== undefined && body.gpa !== null && body.gpa !== "" ? Number(body.gpa) : null,
        description: body.description || null,
        profileId: profile.id,
      },
    })

    return NextResponse.json(serializeEducation(education))
  } catch {
    return NextResponse.json({ error: "Failed to create education" }, { status: 500 })
  }
}
