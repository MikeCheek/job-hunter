import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { LatexCompiler } from "@/lib/services/latex/compiler"
import { TemplateService } from "@/lib/services/latex/templates"
import { mkdir, writeFile } from "fs/promises"
import { join } from "path"

export async function GET() {
  try {
    const versions = await db.coverLetterVersion.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        jobTitle: true,
        company: true,
        createdAt: true,
        pdfPath: true,
      },
    })

    return NextResponse.json(versions)
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch cover letter versions" },
      { status: 500 }
    )
  }
}

async function compileAndSave(latexCode: string): Promise<string> {
  const compiler = new LatexCompiler()
  const pdf = await compiler.compile(latexCode)
  const pdfFileName = `cover-letter-${Date.now()}.pdf`
  const pdfDir = join(process.cwd(), "public", "pdfs")
  await mkdir(pdfDir, { recursive: true })
  await writeFile(join(pdfDir, pdfFileName), pdf)
  return `/api/pdfs/${pdfFileName}`
}

async function resolveTemplateId(templateId: string): Promise<string> {
  // The frontend only ever knows the built-in template's string id (e.g.
  // "modern-cover") — never the real CoverLetterTemplate row id, which
  // only exists in the DB once cover-letter/generate has created it.
  const existing = await db.coverLetterTemplate.findUnique({ where: { id: templateId } })
  if (existing) return existing.id

  const templateService = new TemplateService()
  const builtIn = templateService.getDefaultCoverLetterTemplates().find((t) => t.id === templateId)
  if (!builtIn) {
    throw new Error(`Template not found: ${templateId}`)
  }

  const profile = await db.profile.findFirst()
  if (!profile) {
    throw new Error("No profile found")
  }
  const created = await db.coverLetterTemplate.create({
    data: {
      name: builtIn.name,
      description: builtIn.description,
      latexCode: builtIn.latexCode,
      style: builtIn.style,
      isDefault: true,
      profileId: profile.id,
    },
  })
  return created.id
}

export async function POST(req: NextRequest) {
  try {
    const { latexCode, templateId, jobId, jobTitle, company, name } = await req.json()

    if (!latexCode || !templateId) {
      return NextResponse.json({ error: "latexCode and templateId are required" }, { status: 400 })
    }

    let resolvedTemplateId: string
    try {
      resolvedTemplateId = await resolveTemplateId(templateId)
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Invalid template" }, { status: 400 })
    }

    let pdfPath: string
    try {
      pdfPath = await compileAndSave(latexCode)
    } catch (compileError) {
      const message = compileError instanceof Error ? compileError.message : "Unknown compile error"
      console.error("Cover letter LaTeX compilation failed:", compileError)
      return NextResponse.json({ error: `Failed to compile cover letter: ${message}` }, { status: 500 })
    }

    const version = await db.coverLetterVersion.create({
      data: {
        name: name || (jobTitle && company ? `${jobTitle} - ${company}` : "Saved Cover Letter"),
        jobId: jobId || undefined,
        jobTitle: jobTitle || undefined,
        company: company || undefined,
        templateId: resolvedTemplateId,
        latexCode,
        pdfPath,
      },
    })

    return NextResponse.json({ id: version.id, latexCode: version.latexCode, pdfUrl: version.pdfPath })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save cover letter version"
    console.error("Cover letter version save failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { id, latexCode, templateId } = await req.json()

    if (!id || !latexCode) {
      return NextResponse.json({ error: "id and latexCode are required" }, { status: 400 })
    }

    const existing = await db.coverLetterVersion.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "Cover letter version not found" }, { status: 404 })
    }

    let resolvedTemplateId: string | undefined
    if (templateId) {
      try {
        resolvedTemplateId = await resolveTemplateId(templateId)
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "Invalid template" }, { status: 400 })
      }
    }

    let pdfPath: string
    try {
      pdfPath = await compileAndSave(latexCode)
    } catch (compileError) {
      const message = compileError instanceof Error ? compileError.message : "Unknown compile error"
      console.error("Cover letter LaTeX compilation failed:", compileError)
      return NextResponse.json({ error: `Failed to compile cover letter: ${message}` }, { status: 500 })
    }

    const updated = await db.coverLetterVersion.update({
      where: { id },
      data: {
        latexCode,
        ...(resolvedTemplateId ? { templateId: resolvedTemplateId } : {}),
        pdfPath,
      },
    })

    return NextResponse.json({ id: updated.id, latexCode: updated.latexCode, pdfUrl: updated.pdfPath })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save cover letter version"
    console.error("Cover letter version save failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
