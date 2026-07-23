import { NextRequest, NextResponse } from "next/server"
import {
  parsePositionsCsv,
  parseEducationCsv,
  parseSkillsCsv,
} from "@/lib/services/profile-sync/linkedin-export"

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()

    const positionsFile = formData.get("positions") as File | null
    const educationFile = formData.get("education") as File | null
    const skillsFile = formData.get("skills") as File | null

    if (!positionsFile && !educationFile && !skillsFile) {
      return NextResponse.json(
        { error: "Upload at least one of Positions.csv, Education.csv, or Skills.csv" },
        { status: 400 }
      )
    }

    const experiences = positionsFile ? parsePositionsCsv(await positionsFile.text()) : []
    const education = educationFile ? parseEducationCsv(await educationFile.text()) : []
    const skills = skillsFile ? parseSkillsCsv(await skillsFile.text()) : []

    return NextResponse.json({
      type: "linkedin-export",
      experiences: experiences.length,
      education: education.length,
      skills: skills.length,
      raw: {
        experiences: experiences.map((e) => ({
          position: e.position,
          company: e.company,
          dateRange: e.startDate && e.endDate ? `${e.startDate} - ${e.endDate}` : e.startDate,
          current: !e.endDate,
          description: e.description,
        })),
        education: education.map((e) => ({
          institution: e.institution,
          degree: e.degree,
          field: e.field,
          dateRange: e.startDate && e.endDate ? `${e.startDate} - ${e.endDate}` : e.startDate,
        })),
        skills,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to parse LinkedIn export"
    console.error("LinkedIn export import failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
