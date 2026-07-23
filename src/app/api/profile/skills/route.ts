import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET() {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const skills = await db.skill.findMany({
      where: { profileId: profile.id },
    })

    return NextResponse.json(skills)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch skills" }, { status: 400 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const body = await req.json()
    const skill = await db.skill.create({
      data: {
        name: body.name,
        category: body.category || null,
        proficiency: body.proficiency || null,
        profileId: profile.id,
      },
    })

    return NextResponse.json(skill)
  } catch (error) {
    return NextResponse.json({ error: "Failed to create skill" }, { status: 400 })
  }
}
