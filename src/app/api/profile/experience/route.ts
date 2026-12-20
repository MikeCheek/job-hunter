import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import type { Experience } from "@prisma/client"

function serializeExperience(exp: Experience) {
  return {
    ...exp,
    startDate: exp.startDate ? new Date(exp.startDate).toISOString() : null,
    endDate: exp.endDate ? new Date(exp.endDate).toISOString() : null,
  }
}

export async function GET() {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const experiences = await db.experience.findMany({
      where: { profileId: profile.id },
    })

    return NextResponse.json(experiences.map(serializeExperience))
  } catch {
    return NextResponse.json({ error: "Failed to fetch experiences" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const body = await req.json()
    const experience = await db.experience.create({
      data: {
        company: body.company,
        position: body.position,
        location: body.location || null,
        startDate: new Date(body.startDate),
        endDate: body.endDate ? new Date(body.endDate) : null,
        current: body.current || false,
        description: body.description || null,
        achievements: body.achievements || [],
        profileId: profile.id,
      },
    })

    return NextResponse.json(serializeExperience(experience))
  } catch {
    return NextResponse.json({ error: "Failed to create experience" }, { status: 500 })
  }
}
