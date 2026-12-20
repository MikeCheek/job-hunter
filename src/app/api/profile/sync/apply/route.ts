import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

interface SyncProject {
  name: string
  description?: string
  url?: string
  repoUrl?: string
  readme?: string
  technologies?: string[]
  source?: string
}

interface SyncExperience {
  position: string
  company: string
  dateRange?: string
  current?: boolean
  description?: string
  companyDescription?: string
}

interface SyncEducation {
  institution: string
  degree: string
  field?: string
  dateRange?: string
}

interface SyncSource {
  raw?: {
    projects?: SyncProject[]
    skills?: string[]
  }
}

// LinkedIn (and similar sources) only give free-text date ranges like
// "Jan 2020 - Present" or "2018 - 2022" — best-effort parse into
// {start, end}. Falls back to today's date when nothing parseable is
// found, since startDate is a required field on both models; the user can
// correct it after import.
function parseDateRange(dateRange?: string): { start: Date; end: Date | null } {
  const now = new Date()
  if (!dateRange) return { start: now, end: null }

  const parts = dateRange.split(/[-–—]/).map((p) => p.trim()).filter(Boolean)
  const parseOne = (text: string): Date | null => {
    if (!text || /present|current|now/i.test(text)) return null
    const parsed = new Date(text)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }

  const start = (parts[0] && parseOne(parts[0])) || now
  const end = parts[1] ? parseOne(parts[1]) : null
  return { start, end }
}

// Adds a skill unless one with the same name (case-insensitive) exists.
// Category "Other" matches the categories the Skills manager offers.
async function addSkillIfMissing(profileId: string, rawName: string): Promise<boolean> {
  const name = rawName.trim()
  if (!name) return false
  const existing = await db.skill.findFirst({
    where: { profileId, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  })
  if (existing) return false
  await db.skill.create({ data: { name, category: "Other", profileId } })
  return true
}

export async function POST(req: NextRequest) {
  try {
    const profile = await db.profile.findFirst()
    if (!profile) {
      return NextResponse.json({ error: "Profile not found" }, { status: 404 })
    }

    const body = await req.json()

    // Selective import: the review modal sends exactly what the user
    // checked. If not provided, fall back to importing everything from
    // whichever sources were passed (older behavior, used if the modal is
    // bypassed for any reason).
    if (body.selected) {
      const projects: SyncProject[] = body.selected.projects || []
      const skills: string[] = body.selected.skills || []
      const experiences: SyncExperience[] = body.selected.experiences || []
      const education: SyncEducation[] = body.selected.education || []

      let projectsCreated = 0
      for (const project of projects) {
        if (!project.name) continue
        await db.project.create({
          data: {
            name: project.name,
            description: project.description || null,
            url: project.url || null,
            repoUrl: project.repoUrl || null,
            readme: project.readme || null,
            technologies: project.technologies || [],
            source: project.source || null,
            profileId: profile.id,
          },
        })
        projectsCreated++
      }

      let skillsUpserted = 0
      for (const name of skills) {
        if (typeof name === "string" && (await addSkillIfMissing(profile.id, name))) skillsUpserted++
      }

      let experiencesCreated = 0
      for (const exp of experiences) {
        if (!exp.position && !exp.company) continue
        const { start, end } = parseDateRange(exp.dateRange)
        // Company description has no dedicated field on Experience —
        // fold it into the description text with a clear separator so
        // it's still available (e.g. for the LLM to use later) rather
        // than dropped.
        const description = [exp.description, exp.companyDescription ? `About ${exp.company}: ${exp.companyDescription}` : null]
          .filter(Boolean)
          .join("\n\n")
        await db.experience.create({
          data: {
            position: exp.position || "",
            company: exp.company || "",
            description: description || null,
            startDate: start,
            endDate: exp.current ? null : end,
            current: Boolean(exp.current),
            profileId: profile.id,
          },
        })
        experiencesCreated++
      }

      let educationCreated = 0
      for (const edu of education) {
        if (!edu.institution) continue
        const { start, end } = parseDateRange(edu.dateRange)
        await db.education.create({
          data: {
            institution: edu.institution,
            degree: edu.degree || "",
            field: edu.field || null,
            startDate: start,
            endDate: end,
            profileId: profile.id,
          },
        })
        educationCreated++
      }

      const merges: Array<{ type: "project" | "experience" | "education"; existingId: string; data: unknown }> =
        body.selected.merges || []
      let merged = 0
      for (const m of merges) {
        if (m.type === "project") {
          const existingProject = await db.project.findUnique({ where: { id: m.existingId } })
          if (!existingProject) continue
          const data = m.data as SyncProject
          await db.project.update({
            where: { id: m.existingId },
            data: {
              description: existingProject.description || data.description || existingProject.description,
              url: existingProject.url || data.url || existingProject.url,
              repoUrl: existingProject.repoUrl || data.repoUrl || existingProject.repoUrl,
              readme: existingProject.readme || data.readme || existingProject.readme,
              technologies: Array.from(
                new Set([...(existingProject.technologies || []), ...(data.technologies || [])])
              ),
            },
          })
          merged++
        } else if (m.type === "experience") {
          const existingExp = await db.experience.findUnique({ where: { id: m.existingId } })
          if (!existingExp) continue
          const data = m.data as SyncExperience
          const companyNote = data.companyDescription ? `About ${data.company}: ${data.companyDescription}` : null
          const description =
            existingExp.description ||
            [data.description, companyNote].filter(Boolean).join("\n\n") ||
            existingExp.description
          await db.experience.update({
            where: { id: m.existingId },
            data: { description },
          })
          merged++
        } else if (m.type === "education") {
          const existingEdu = await db.education.findUnique({ where: { id: m.existingId } })
          if (!existingEdu) continue
          const data = m.data as SyncEducation
          await db.education.update({
            where: { id: m.existingId },
            data: {
              field: existingEdu.field || data.field || existingEdu.field,
            },
          })
          merged++
        }
      }

      return NextResponse.json({ projectsCreated, skillsUpserted, experiencesCreated, educationCreated, merged })
    }

    const sources: SyncSource[] = [body.github, body.kaggle, body.portfolio].filter(Boolean)

    let projectsCreated = 0
    let skillsUpserted = 0

    for (const source of sources) {
      const projects = source.raw?.projects || []
      for (const project of projects) {
        if (!project.name) continue
        await db.project.create({
          data: {
            name: project.name,
            description: project.description || null,
            url: project.url || null,
            repoUrl: project.repoUrl || null,
            readme: project.readme || null,
            technologies: project.technologies || [],
            source: project.source || null,
            profileId: profile.id,
          },
        })
        projectsCreated++
      }

      const skills = source.raw?.skills || []
      for (const name of skills) {
        if (typeof name === "string" && (await addSkillIfMissing(profile.id, name))) skillsUpserted++
      }
    }

    return NextResponse.json({ projectsCreated, skillsUpserted })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to apply synced data"
    console.error("Apply synced data failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
