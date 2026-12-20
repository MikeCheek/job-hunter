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
  } catch {
    return NextResponse.json({ error: "Failed to fetch skills" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const body = await req.json()
    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (!name) {
      return NextResponse.json({ error: "Skill name is required" }, { status: 400 })
    }
    // The DB constraint is case-sensitive; treat "Python" and "python" as
    // the same skill.
    const duplicate = await db.skill.findFirst({
      where: { profileId: profile.id, name: { equals: name, mode: "insensitive" } },
    })
    if (duplicate) {
      return NextResponse.json({ error: `"${duplicate.name}" is already in your skills` }, { status: 409 })
    }
    const skill = await db.skill.create({
      data: {
        name,
        category: body.category || null,
        proficiency: body.proficiency || null,
        profileId: profile.id,
      },
    })

    return NextResponse.json(skill)
  } catch {
    return NextResponse.json({ error: "Failed to create skill" }, { status: 500 })
  }
}
