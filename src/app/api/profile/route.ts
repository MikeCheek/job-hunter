import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

function mapProfileToForm(profile: any) {
  const nameParts = (profile.name || "").split(" ")
  return {
    id: profile.id,
    firstName: nameParts[0] || "",
    lastName: nameParts.slice(1).join(" ") || "",
    email: profile.email || "",
    phone: profile.phone || "",
    location: profile.location || "",
    summary: profile.summary || "",
    linkedinUrl: profile.linkedInUrl || "",
    githubUrl: profile.githubUsername || "",
    portfolioUrl: profile.portfolioUrl || "",
    githubUsername: profile.githubUsername || "",
    profilePictureUrl: profile.profilePictureUrl || "",
    skillsCount: profile.skills?.length ?? 0,
    experiencesCount: profile.experiences?.length ?? 0,
    projectsCount: profile.projects?.length ?? 0,
    educationCount: profile.education?.length ?? 0,
    certificationsCount: profile.certifications?.length ?? 0,
  }
}

export async function GET() {
  try {
    const profile = await db.profile.findFirst({
      include: {
        skills: true,
        experiences: true,
        projects: true,
        education: true,
        certifications: true,
        settings: true,
      },
    })

    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    return NextResponse.json(mapProfileToForm(profile))
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json()

    const existing = await db.profile.findFirst()

    const dbData: Record<string, any> = {}

    if (body.name !== undefined) {
      dbData.name = body.name
    }
    if (body.firstName !== undefined) {
      dbData.name = `${body.firstName} ${body.lastName || ""}`.trim() || "User"
    }
    if (body.email !== undefined) dbData.email = body.email || null
    if (body.phone !== undefined) dbData.phone = body.phone || null
    if (body.location !== undefined) dbData.location = body.location || null
    if (body.summary !== undefined) dbData.summary = body.summary || null
    if (body.linkedinUrl !== undefined) dbData.linkedInUrl = body.linkedinUrl || null
    if (body.linkedInUrl !== undefined) dbData.linkedInUrl = body.linkedInUrl || null
    if (body.githubUrl !== undefined) dbData.githubUsername = body.githubUrl || null
    if (body.githubUsername !== undefined) dbData.githubUsername = body.githubUsername || null
    if (body.portfolioUrl !== undefined) dbData.portfolioUrl = body.portfolioUrl || null
    if (body.profilePictureUrl !== undefined) dbData.profilePictureUrl = body.profilePictureUrl || null

    if (!existing) {
      const profile = await db.profile.create({
        data: {
          name: dbData.name || "User",
          email: dbData.email || null,
          phone: dbData.phone || null,
          location: dbData.location || null,
          linkedInUrl: dbData.linkedInUrl || null,
          githubUsername: dbData.githubUsername || null,
          portfolioUrl: dbData.portfolioUrl || null,
          summary: dbData.summary || null,
          profilePictureUrl: dbData.profilePictureUrl || null,
        },
        include: {
          skills: true,
          experiences: true,
          projects: true,
          education: true,
          certifications: true,
          settings: true,
        },
      })
      return NextResponse.json(mapProfileToForm(profile))
    }

    const profile = await db.profile.update({
      where: { id: existing.id },
      data: dbData,
      include: {
        skills: true,
        experiences: true,
        projects: true,
        education: true,
        certifications: true,
        settings: true,
      },
    })

    return NextResponse.json(mapProfileToForm(profile))
  } catch (error) {
    console.error("Profile update error:", error)
    return NextResponse.json({ error: "Failed to update profile" }, { status: 500 })
  }
}
