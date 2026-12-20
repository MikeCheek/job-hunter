import { NextRequest, NextResponse } from "next/server"
import { generateDocument, DocumentGenerationError } from "@/lib/services/document-generation"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const result = await generateDocument("cover-letter", {
      jobId: body.jobId,
      templateId: body.templateId,
      rules: body.rules,
      focusAreas: body.focusAreas,
      tone: body.tone,
      versionId: body.versionId,
    })
    return NextResponse.json({
      coverLetterVersionId: result.id,
      latex: result.latex,
      usedAi: result.usedAi,
      aiError: result.aiError,
      warnings: result.warnings,
    })
  } catch (error) {
    if (error instanceof DocumentGenerationError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    const message = error instanceof Error ? error.message : "Failed to generate cover letter"
    console.error("cover letter generation failed:", error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
