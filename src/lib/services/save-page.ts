import { createHash } from "crypto"
import type { Job, Prisma } from "@prisma/client"
import type { AiService } from "@/lib/ai"
import { db } from "@/lib/db"
import { adText, cleanedText, enrichmentUpdate, extractWithAi, isDescriptionThin, readAdHtml } from "@/lib/services/job-enrichment"
import { readJobPage } from "@/lib/services/job-page"
import { detectJobType, detectRemote, detectSeniority, looksLikeEnglish } from "@/lib/services/job-local-extraction"
import { postingId } from "@/lib/services/job-search/job-id"
import { parseSalary } from "@/lib/salary"

// The "Save to JobFinder" button sends the page the person has open. Nothing is
// fetched from the site, so it also works where apps are blocked or a login is
// needed.

export interface SavedPage {
  url: string
  html: string
  // The browser tab's title.
  pageTitle?: string
  // Text selected on the page: the ad, when the person marked it.
  selection?: string
  // Filled in by the person when they couldn't be found.
  title?: string
  company?: string
}

export type SavePageResult =
  | { job: Job; isNew: boolean }
  | { missing: { title: string; company: string; reason: string } }

const MIN_SELECTION = 150
const MAX_TEXT = 15_000

// One address per ad, however its page was reached.
export function adAddress(url: string): { url: string; source: string } {
  const parsed = new URL(url)
  const host = parsed.hostname
  if (/(^|\.)linkedin\.com$/.test(host)) {
    const id = parsed.searchParams.get("currentJobId") ?? parsed.pathname.match(/\/jobs\/view\/(?:[^/]*-)?(\d{6,})/)?.[1]
    return { source: "linkedin", url: id && /^\d+$/.test(id) ? `https://www.linkedin.com/jobs/view/${id}` : url }
  }
  if (/(^|\.)indeed\.com$/.test(host)) {
    const id = parsed.searchParams.get("vjk") ?? parsed.searchParams.get("jk")
    return { source: "indeed", url: id && /^[0-9a-z]+$/i.test(id) ? `${parsed.origin}/viewjob?jk=${id}` : url }
  }
  if (/(^|\.)adzuna\.[a-z.]+$/.test(host)) return { source: "adzuna", url }
  parsed.hash = ""
  for (const name of [...parsed.searchParams.keys()]) {
    if (/^(utm_|gclid|fbclid|trk|ref$|source$)/i.test(name)) parsed.searchParams.delete(name)
  }
  return { source: "manual", url: parsed.toString() }
}

export async function savePage(page: SavedPage, ai: Pick<AiService, "generateRaw"> | null, aiReason = ""): Promise<SavePageResult> {
  const { source, url } = adAddress(page.url)
  const found = readJobPage(page.html, url)
  const selection = (page.selection ?? "").trim()

  let title = page.title?.trim() || found.title
  let company = page.company?.trim() || found.company
  let location = found.location
  let details: Prisma.JobUpdateInput
  if (selection.length >= MIN_SELECTION) {
    const text = selection.slice(0, MAX_TEXT)
    const salary = parseSalary(text)
    details = {
      ...adText(text, looksLikeEnglish(text)),
      ...(salary && { salaryMin: salary.min, salaryMax: salary.max, currency: salary.currency, salaryPeriod: salary.period }),
      jobType: detectJobType(text, title),
      seniorityLevel: detectSeniority(text, title),
      remote: detectRemote(text, title, location),
    }
  } else {
    const reading = readAdHtml(page.html, url, "[save-page]")
    if (!reading.enriched) {
      return { missing: { title, company, reason: "No ad text was found on that page. Open the job itself, or select its text, and press the button again." } }
    }
    details = enrichmentUpdate(reading)
  }

  // Not a page that says what's what: the AI reads it.
  let problem = ""
  if (!title || !company) {
    if (!ai) problem = aiReason
    else {
      try {
        const text = details.description as string
        const context = [page.pageTitle, text].filter(Boolean).join("\n")
        const extracted = await extractWithAi(context, details.textState === "original", ai)
        title ||= extracted.title.trim()
        company ||= extracted.company.trim()
        location ||= extracted.location.trim()
        if (details.textState === "raw") {
          details = {
            ...details,
            ...cleanedText(
              {
                description: text,
                salaryMin: (details.salaryMin as number | null | undefined) ?? null,
                salaryMax: (details.salaryMax as number | null | undefined) ?? null,
                jobType: (details.jobType as string | undefined) ?? null,
                seniorityLevel: (details.seniorityLevel as string | undefined) ?? null,
                remote: (details.remote as boolean | undefined) ?? null,
                requirements: [],
                responsibilities: [],
              },
              extracted
            ),
          }
        }
      } catch (err) {
        problem = err instanceof Error ? err.message : String(err)
      }
    }
  }
  if (!title || !company) {
    return {
      missing: {
        title: title || (page.pageTitle ?? "").trim(),
        company,
        reason: `The page doesn't clearly say ${title ? "which company this is" : company ? "what the job is called" : "the job's title and company"}.${problem ? ` (The AI couldn't help: ${problem})` : ""}`,
      },
    }
  }

  const externalId =
    source === "manual"
      ? `saved-${createHash("sha1").update(url).digest("hex").slice(0, 20)}`
      : postingId(source, { title, company, location, url })
  const existing = await db.job.findUnique({ where: { externalId } })
  if (!existing) {
    const job = await db.job.create({
      data: {
        ...(details as Prisma.JobCreateInput),
        externalId,
        title,
        company,
        location: location || null,
        source,
        sourceUrl: url,
        postedDate: found.posting?.postedAt ? new Date(found.posting.postedAt) : null,
      },
    })
    return { job, isNew: true }
  }
  // Text that is complete, and maybe already translated, stays.
  const incomplete = isDescriptionThin(existing.description) || existing.textState !== null
  const job = await db.job.update({ where: { id: existing.id }, data: { hidden: false, ...(incomplete && details) } })
  return { job, isNew: false }
}
