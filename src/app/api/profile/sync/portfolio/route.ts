import { NextRequest, NextResponse } from "next/server"
import { PortfolioSync } from "@/lib/services/profile-sync/portfolio"

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json()

    if (!url) {
      return NextResponse.json({ error: "URL is required" }, { status: 400 })
    }

    const portfolioSync = new PortfolioSync()
    const data = await portfolioSync.fetchSite(url)

    const projects = data.projects.map((project) => ({
      name: project.name,
      description: project.description,
      technologies: project.technologies,
      url: project.url,
      source: "portfolio",
    }))

    return NextResponse.json({
      type: "portfolio",
      projects: projects.length,
      bio: data.bio,
      raw: {
        projects,
        skills: data.technologies,
      },
    })
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch portfolio data" }, { status: 400 })
  }
}
