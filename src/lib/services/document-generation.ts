import { db } from "@/lib/db"
import { getAiService } from "@/lib/ai"
import { finishJobText, isTextUnfinished } from "@/lib/services/job-enrichment"
import { CvBuilder, type AiAdapter } from "@/lib/services/latex/builder"
import { resolveTemplate, type DocumentKind } from "@/lib/services/document-templates"
import { deletePdf } from "@/lib/services/pdf-storage"

export class DocumentGenerationError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

export interface GenerateDocumentInput {
  jobId: string
  templateId: string
  rules?: unknown
  // Extra emphasis requested from the "Customize" panel.
  focusAreas?: unknown
  // Tone picked for a cover letter ("confident", "concise"…).
  tone?: unknown
  // When set, regenerate INTO this version instead of creating a new one
  // (Customize / Regenerate used to leave an orphan version every click).
  versionId?: unknown
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.trim().length > 0) : []
}

// Shared by /api/cv/generate and /api/cover-letter/generate, which were
// near-identical copies with their own provider setup.
export async function generateDocument(kind: DocumentKind, input: GenerateDocumentInput) {
  if (!input.jobId || !input.templateId) {
    throw new DocumentGenerationError("jobId and templateId are required", 400)
  }

  let job = await db.job.findUnique({ where: { id: input.jobId } })
  if (!job) throw new DocumentGenerationError("Job not found", 404)

  const profile = await db.profile.findFirst({
    include: { skills: true, experiences: true, projects: true, education: true, certifications: true },
  })
  if (!profile) throw new DocumentGenerationError("Profile not found", 404)

  let template
  try {
    template = await resolveTemplate(kind, input.templateId)
  } catch (err) {
    throw new DocumentGenerationError(err instanceof Error ? err.message : "Template not found", 404)
  }

  const { ai, settings, reason } = await getAiService()
  if (ai && isTextUnfinished(job)) {
    // The text as it is still says what the job needs.
    job = await finishJobText(job, ai).catch(() => job!)
  }
  // Without AI the builder falls back to non-AI content built straight from
  // the profile, so generation still works — just untailored.
  const adapter: AiAdapter = ai ?? {
    generate: async () => {
      throw new Error(reason || "No AI provider configured")
    },
  }

  const configuredRules = kind === "cv" ? settings?.cvRules : settings?.coverLetterRules
  const requestRules = stringArray(input.rules)
  const rules = [...(requestRules.length > 0 ? requestRules : configuredRules ?? [])]
  const focusAreas = stringArray(input.focusAreas)
  if (focusAreas.length > 0) {
    rules.push(`Put particular emphasis on: ${focusAreas.join(", ")}`)
  }

  if (typeof input.tone === "string" && /^[a-z -]{1,30}$/i.test(input.tone)) {
    rules.push(`Tone: ${input.tone}`)
  }

  const builder = new CvBuilder()
  const { latex, usedAi, aiError, warnings } =
    kind === "cv"
      ? await builder.buildCv(job, profile, template.latexCode, adapter, rules)
      : await builder.buildCoverLetter(job, profile, template.latexCode, adapter, rules)

  const data = {
    name: `${job.title} - ${job.company}`,
    jobId: job.id,
    jobTitle: job.title,
    company: job.company,
    templateId: template.dbId,
    latexCode: latex,
    pdfPath: null,
  }

  const versionId = typeof input.versionId === "string" ? input.versionId : null
  if (kind === "cv") {
    const existing = versionId ? await db.cvVersion.findUnique({ where: { id: versionId } }) : null
    if (existing) await deletePdf(existing.pdfPath)
    const version = existing
      ? await db.cvVersion.update({ where: { id: existing.id }, data })
      : await db.cvVersion.create({ data })
    return { id: version.id, latex: version.latexCode, usedAi, aiError, warnings }
  }
  const existing = versionId ? await db.coverLetterVersion.findUnique({ where: { id: versionId } }) : null
  if (existing) await deletePdf(existing.pdfPath)
  const version = existing
    ? await db.coverLetterVersion.update({ where: { id: existing.id }, data })
    : await db.coverLetterVersion.create({ data })
  return { id: version.id, latex: version.latexCode, usedAi, aiError, warnings }
}
