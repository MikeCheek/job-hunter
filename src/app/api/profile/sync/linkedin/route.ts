import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { LinkedInSync, LinkedInAuthwallError } from "@/lib/services/profile-sync/linkedin"

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }
    if (!profile.linkedInUrl) {
      return NextResponse.json(
        { error: "Add your LinkedIn profile URL in Basic Info first, then sync from here." },
        { status: 400 }
      )
    }

    const linkedInSync = new LinkedInSync()
    const data = await linkedInSync.fetchProfile(profile.linkedInUrl)

    return NextResponse.json({
      type: "linkedin",
      name: data.name,
      headline: data.headline,
      experiences: data.experiences.length,
      education: data.education.length,
      projects: data.projects.length,
      raw: {
        experiences: data.experiences.map((e) => ({
          position: e.title,
          company: e.company,
          dateRange: e.dateRange,
          current: e.current,
          description: e.description,
          companyDescription: e.companyDescription,
        })),
        education: data.education.map((e) => ({
          institution: e.school,
          degree: e.degree,
          field: e.field,
          dateRange: e.dateRange,
        })),
        projects: data.projects.map((p) => ({
          name: p.name,
          description: p.description,
          url: p.url,
          technologies: [],
          source: "linkedin",
          media: p.media,
        })),
      },
    })
  } catch (error) {
    if (error instanceof LinkedInAuthwallError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    const message = error instanceof Error ? error.message : "Failed to sync LinkedIn"
    console.error("LinkedIn sync failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
