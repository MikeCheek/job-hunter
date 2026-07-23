import { NextResponse } from "next/server"
import { TemplateService } from "@/lib/services/latex/templates"

export async function GET() {
  try {
    const templateService = new TemplateService()
    const templates = templateService.getDefaultCoverLetterTemplates()

    return NextResponse.json(templates)
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch templates" }, { status: 400 })
  }
}
