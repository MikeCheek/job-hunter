import { NextRequest, NextResponse } from "next/server"
import { generateDocument, DocumentGenerationError } from "@/lib/services/document-generation"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const result = await generateDocument("cv", {
      jobId: body.jobId,
      templateId: body.templateId,
      rules: body.rules,
      focusAreas: body.focusAreas,
      versionId: body.versionId,
    })
    return NextResponse.json({
      cvVersionId: result.id,
      latex: result.latex,
      usedAi: result.usedAi,
      aiError: result.aiError,
      warnings: result.warnings,
    })
  } catch (error) {
    if (error instanceof DocumentGenerationError) {
      return NextResponse.json({ error: error.message }, { status: error.status })
    }
    const message = error instanceof Error ? error.message : "Failed to generate CV"
    console.error("CV generation failed:", error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
