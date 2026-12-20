import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { LatexCompiler } from "@/lib/services/latex/compiler"
import { fitOnePage, wantsOnePage } from "@/lib/services/latex/page-fit"
import { DEFAULT_COVER_LETTER_RULES, DEFAULT_CV_RULES } from "@/lib/services/latex/rules"
import { resolveTemplate, type DocumentKind } from "@/lib/services/document-templates"
import { savePdf, deletePdf } from "@/lib/services/pdf-storage"

// Shared implementation of /api/cv/versions and /api/cover-letter/versions
// (previously two copy-pasted files).

const MAX_LATEX_LENGTH = 200_000

const LABEL: Record<DocumentKind, string> = { cv: "CV", "cover-letter": "cover letter" }

// Compiles the document, making the text smaller if it goes over the one page
// the rules ask for. The rules come from the builder when it has its own.
async function compileToPdf(kind: DocumentKind, latexCode: string, ownRules: unknown) {
  const settings = await db.userSettings.findFirst({ select: { cvRules: true, coverLetterRules: true } })
  const rules = Array.isArray(ownRules)
    ? ownRules.filter((r): r is string => typeof r === "string")
    : kind === "cv"
      ? settings?.cvRules ?? DEFAULT_CV_RULES
      : settings?.coverLetterRules ?? DEFAULT_COVER_LETTER_RULES

  const compiler = new LatexCompiler()
  if (!wantsOnePage(rules)) {
    const { pdf } = await compiler.compile(latexCode)
    return { pdfPath: await savePdf(kind, pdf), latexCode }
  }
  const fitted = await fitOnePage(compiler, latexCode)
  const notice =
    fitted.pages !== null && fitted.pages > 1
      ? `This ${LABEL[kind]} takes ${fitted.pages} pages. Shorten it to fit on one.`
      : fitted.latex !== latexCode
        ? `The text was made smaller so that the ${LABEL[kind]} fits on one page.`
        : undefined
  return { pdfPath: await savePdf(kind, fitted.pdf), latexCode: fitted.latex, notice }
}

export async function listVersions(kind: DocumentKind) {
  const select = { id: true, name: true, jobTitle: true, company: true, createdAt: true, pdfPath: true }
  try {
    const versions =
      kind === "cv"
        ? await db.cvVersion.findMany({ orderBy: { createdAt: "desc" }, select })
        : await db.coverLetterVersion.findMany({ orderBy: { createdAt: "desc" }, select })
    return NextResponse.json(versions)
  } catch (error) {
    console.error(`Failed to fetch ${LABEL[kind]} versions:`, error)
    return NextResponse.json({ error: `Failed to fetch ${LABEL[kind]} versions` }, { status: 500 })
  }
}

// POST (create) and PUT (update + recompile) both compile the LaTeX first,
// so a version only ever points at a PDF that matches its LaTeX.
export async function saveVersion(kind: DocumentKind, req: NextRequest, mode: "create" | "update") {
  try {
    const body = await req.json()
    const { id, latexCode: submitted, templateId, jobId, jobTitle, company, name } = body ?? {}

    if (typeof submitted !== "string" || !submitted.trim()) {
      return NextResponse.json({ error: "latexCode is required" }, { status: 400 })
    }
    if (submitted.length > MAX_LATEX_LENGTH) {
      return NextResponse.json({ error: "LaTeX document is too large" }, { status: 413 })
    }
    if (mode === "create" && !templateId) {
      return NextResponse.json({ error: "templateId is required" }, { status: 400 })
    }
    if (mode === "update" && !id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 })
    }

    const existing =
      mode === "update"
        ? kind === "cv"
          ? await db.cvVersion.findUnique({ where: { id } })
          : await db.coverLetterVersion.findUnique({ where: { id } })
        : null
    if (mode === "update" && !existing) {
      return NextResponse.json({ error: `${LABEL[kind]} version not found` }, { status: 404 })
    }

    let resolvedTemplateId: string | undefined
    if (templateId) {
      try {
        resolvedTemplateId = (await resolveTemplate(kind, templateId)).dbId
      } catch (err) {
        return NextResponse.json({ error: err instanceof Error ? err.message : "Invalid template" }, { status: 400 })
      }
    }

    let compiled: Awaited<ReturnType<typeof compileToPdf>>
    try {
      compiled = await compileToPdf(kind, submitted, body.rules)
    } catch (compileError) {
      const message = compileError instanceof Error ? compileError.message : "Unknown compile error"
      console.error(`${LABEL[kind]} LaTeX compilation failed:`, compileError)
      // A LaTeX error is a problem with the submitted document, not the server.
      return NextResponse.json({ error: `Failed to compile ${LABEL[kind]}: ${message}` }, { status: 422 })
    }

    const { pdfPath, latexCode, notice } = compiled

    if (existing) {
      await deletePdf(existing.pdfPath)
      const data = { latexCode, pdfPath, ...(resolvedTemplateId ? { templateId: resolvedTemplateId } : {}) }
      const updated =
        kind === "cv"
          ? await db.cvVersion.update({ where: { id: existing.id }, data })
          : await db.coverLetterVersion.update({ where: { id: existing.id }, data })
      return NextResponse.json({ id: updated.id, latexCode: updated.latexCode, pdfUrl: updated.pdfPath, notice })
    }

    const fallbackName = kind === "cv" ? "Saved CV" : "Saved Cover Letter"
    const data = {
      name: name || (jobTitle && company ? `${jobTitle} - ${company}` : fallbackName),
      jobId: jobId || undefined,
      jobTitle: jobTitle || undefined,
      company: company || undefined,
      templateId: resolvedTemplateId!,
      latexCode,
      pdfPath,
    }
    const created =
      kind === "cv" ? await db.cvVersion.create({ data }) : await db.coverLetterVersion.create({ data })
    return NextResponse.json({ id: created.id, latexCode: created.latexCode, pdfUrl: created.pdfPath, notice })
  } catch (error) {
    const message = error instanceof Error ? error.message : `Failed to save ${LABEL[kind]} version`
    console.error(`${LABEL[kind]} version save failed:`, error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
