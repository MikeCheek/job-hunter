import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function GET() {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const projects = await db.project.findMany({
      where: { profileId: profile.id },
    })

    return NextResponse.json(projects)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch projects" }, { status: 400 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const body = await req.json()
    const project = await db.project.create({
      data: {
        name: body.name,
        description: body.description || null,
        url: body.url || null,
        repoUrl: body.repoUrl || null,
        technologies: body.technologies || [],
        highlights: body.highlights || [],
        source: body.source || null,
        profileId: profile.id,
      },
    })

    return NextResponse.json(project)
  } catch (error) {
    return NextResponse.json({ error: "Failed to create project" }, { status: 400 })
  }
}
