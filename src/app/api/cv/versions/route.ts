import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { LatexCompiler } from "@/lib/services/latex/compiler"
import { TemplateService } from "@/lib/services/latex/templates"
import { mkdir, writeFile } from "fs/promises"
import { join } from "path"

export async function GET() {
  try {
    const versions = await db.cvVersion.findMany({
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
      { error: "Failed to fetch CV versions" },
      { status: 500 }
    )
  }
}

async function compileAndSave(latexCode: string): Promise<string> {
  const compiler = new LatexCompiler()
  const pdf = await compiler.compile(latexCode)
  const pdfFileName = `cv-${Date.now()}.pdf`
  const pdfDir = join(process.cwd(), "public", "pdfs")
  await mkdir(pdfDir, { recursive: true })
  await writeFile(join(pdfDir, pdfFileName), pdf)
  return `/api/pdfs/${pdfFileName}`
}

async function resolveTemplateId(templateId: string): Promise<string> {
  // The frontend only ever knows the built-in template's string id (e.g.
  // "modern") from GET /api/cv/templates — never the real CvTemplate row
  // id, which only exists in the DB once cv/generate has created it. If
  // templateId is already a real DB id this find succeeds immediately;
  // otherwise resolve/create the matching built-in template's DB row.
  const existing = await db.cvTemplate.findUnique({ where: { id: templateId } })
  if (existing) return existing.id

  const templateService = new TemplateService()
  const builtIn = templateService.getDefaultCvTemplates().find((t) => t.id === templateId)
  if (!builtIn) {
    throw new Error(`Template not found: ${templateId}`)
  }

  const profile = await db.profile.findFirst()
  if (!profile) {
    throw new Error("No profile found")
  }
  const created = await db.cvTemplate.create({
    data: {
      name: builtIn.name,
      description: builtIn.description,
      latexCode: builtIn.latexCode,
      style: builtIn.style,
      maxPages: builtIn.maxPages,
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
      console.error("CV LaTeX compilation failed:", compileError)
      return NextResponse.json({ error: `Failed to compile CV: ${message}` }, { status: 500 })
    }

    const version = await db.cvVersion.create({
      data: {
        name: name || (jobTitle && company ? `${jobTitle} - ${company}` : "Saved CV"),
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
    const message = error instanceof Error ? error.message : "Failed to save CV version"
    console.error("CV version save failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { id, latexCode, templateId } = await req.json()

    if (!id || !latexCode) {
      return NextResponse.json({ error: "id and latexCode are required" }, { status: 400 })
    }

    const existing = await db.cvVersion.findUnique({ where: { id } })
    if (!existing) {
      return NextResponse.json({ error: "CV version not found" }, { status: 404 })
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
      console.error("CV LaTeX compilation failed:", compileError)
      return NextResponse.json({ error: `Failed to compile CV: ${message}` }, { status: 500 })
    }

    const updated = await db.cvVersion.update({
      where: { id },
      data: {
        latexCode,
        ...(resolvedTemplateId ? { templateId: resolvedTemplateId } : {}),
        pdfPath,
      },
    })

    return NextResponse.json({ id: updated.id, latexCode: updated.latexCode, pdfUrl: updated.pdfPath })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save CV version"
    console.error("CV version save failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
