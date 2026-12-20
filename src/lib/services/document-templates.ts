import { db } from "@/lib/db"
import { TemplateService } from "@/lib/services/latex/templates"

export type DocumentKind = "cv" | "cover-letter"

export interface ResolvedTemplate {
  // Real DB row id (CvTemplate / CoverLetterTemplate), for foreign keys.
  dbId: string
  // LaTeX to fill. For built-in templates this is always the CURRENT code
  // version rather than the copy stored in the DB row, so template fixes in
  // code take effect without migrating old rows.
  latexCode: string
}

// The frontend knows built-in templates by their string id ("modern",
// "formal", …); versions need a real DB row to reference. This finds or
// creates exactly ONE row per built-in template — previously a new row was
// inserted on every generate/save. A real DB id is also accepted as-is.
export async function resolveTemplate(kind: DocumentKind, templateId: string): Promise<ResolvedTemplate> {
  const templateService = new TemplateService()
  const builtIns = kind === "cv" ? templateService.getDefaultCvTemplates() : templateService.getDefaultCoverLetterTemplates()
  const builtIn = builtIns.find((t) => t.id === templateId)

  const existingById =
    kind === "cv"
      ? await db.cvTemplate.findUnique({ where: { id: templateId } })
      : await db.coverLetterTemplate.findUnique({ where: { id: templateId } })
  if (existingById) {
    const matchingBuiltIn = existingById.isDefault ? builtIns.find((t) => t.name === existingById.name) : undefined
    return { dbId: existingById.id, latexCode: matchingBuiltIn?.latexCode ?? existingById.latexCode }
  }

  if (!builtIn) throw new Error(`Template not found: ${templateId}`)

  const profile = await db.profile.findFirst({ select: { id: true } })
  if (!profile) throw new Error("No profile found — create your profile first")

  const where = { profileId: profile.id, name: builtIn.name, isDefault: true }
  const existing =
    kind === "cv"
      ? await db.cvTemplate.findFirst({ where, orderBy: { id: "asc" } })
      : await db.coverLetterTemplate.findFirst({ where, orderBy: { id: "asc" } })
  if (existing) return { dbId: existing.id, latexCode: builtIn.latexCode }

  const base = {
    name: builtIn.name,
    description: builtIn.description,
    latexCode: builtIn.latexCode,
    style: builtIn.style,
    isDefault: true,
    profileId: profile.id,
  }
  const created =
    kind === "cv"
      ? await db.cvTemplate.create({ data: { ...base, maxPages: "maxPages" in builtIn ? (builtIn.maxPages as number) : 1 } })
      : await db.coverLetterTemplate.create({ data: base })
  return { dbId: created.id, latexCode: builtIn.latexCode }
}
