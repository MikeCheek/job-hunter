import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { decryptSecret } from "@/lib/secrets"
import { GitHubSync } from "@/lib/services/profile-sync/github"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))

    const profile = await db.profile.findFirst()
    const settings = profile
      ? await db.userSettings.findUnique({ where: { profileId: profile.id } })
      : null
    const token = decryptSecret(settings?.githubToken) || process.env.GITHUB_TOKEN || undefined

    let username = body.username as string | undefined
    const githubSync = new GitHubSync()

    if (!username) {
      if (!token) {
        return NextResponse.json(
          { error: "GitHub username is required (or configure a GitHub token in Settings to skip this)" },
          { status: 400 }
        )
      }
      try {
        username = await githubSync.fetchUsernameFromToken(token)
      } catch {
        return NextResponse.json(
          { error: "Could not determine your GitHub username from the configured token. Check the token in Settings, or enter a username directly." },
          { status: 400 }
        )
      }
    }

    const data = await githubSync.fetchProfile(username, token)

    const languageCounts = new Map<string, number>()
    for (const project of data.projects) {
      for (const lang of project.languages) {
        languageCounts.set(lang, (languageCounts.get(lang) || 0) + 1)
      }
    }
    const skills = Array.from(languageCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([lang]) => lang)

    return NextResponse.json({
      type: "github",
      username,
      projects: data.projects.length,
      skills,
      bio: data.bio,
      raw: {
        projects: data.projects.map((project) => ({
          name: project.name,
          description: project.description,
          url: project.url,
          repoUrl: project.repoUrl,
          readme: project.readme,
          technologies: project.languages,
          source: "github",
        })),
        skills,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch GitHub data"
    console.error("GitHub sync failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
