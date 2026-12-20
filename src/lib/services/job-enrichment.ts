import type { Job, Prisma } from "@prisma/client"
import type { AiService } from "@/lib/ai"
import { jobAnalysisSchema } from "@/lib/ai/schemas/job-analysis"
import type { FullProfile } from "@/types"
import { db } from "@/lib/db"
import { languageOf } from "@/lib/ai/grounding"
import { checkedSalary } from "@/lib/ai/schemas/salary-fields"
import { extractedJobSchema, type ExtractedJob } from "@/lib/ai/schemas/extracted-job"
import { buildJobExtractionPrompt } from "@/lib/ai/prompts/job-extraction"
import { extractJsonFromAiResponse } from "@/lib/ai/json-extraction"
import { tryLocalExtraction } from "@/lib/services/job-local-extraction"
import axios from "axios"
import { normalizeSalary } from "@/lib/salary"
import { fetchJobPage, isClosed, RateLimitedError, readJobPage } from "@/lib/services/job-page"
import { seniorityLabel } from "@/lib/services/job-search/normalize"

// Getting a job's text takes two steps:
//  1. readAd() reads the page without AI. That's enough to score the job.
//  2. finishJobText() translates an ad that isn't in English, or cleans up a
//     page whose layout isn't known. It takes an AI call (some 20 seconds on a
//     local model), so it only runs for jobs somebody opens or uses.
// Job.textState says whether step 2 is still to do.

export const THIN_DESCRIPTION_LENGTH = 100

export function isDescriptionThin(description: string | null | undefined): boolean {
  return (
    !description ||
    description.length < THIN_DESCRIPTION_LENGTH ||
    description.trim() === "No description available"
  )
}

// There's nothing to judge a job on.
export function hasNoDescription(description: string | null | undefined): boolean {
  return !description?.trim() || description.trim() === "No description available"
}

export type AdEvidence = "full" | "beginning" | "raw" | "none"

export function adEvidence(job: { description: string; textState: string | null }): AdEvidence {
  if (hasNoDescription(job.description)) return "none"
  if (job.textState === "snippet") return "beginning"
  if (job.textState === "raw") return "raw"
  return isDescriptionThin(job.description) ? "none" : "full"
}

export const isTextUnfinished = (job: { textState: string | null }): boolean =>
  job.textState === "original" || job.textState === "raw"

const LANGUAGE_NAMES: Record<string, string> = { it: "Italian", de: "German", fr: "French", es: "Spanish" }

export interface AdText {
  description: string
  textState: "original" | "raw" | null
  originalLanguage?: string
}

// For text known to be the ad's own.
export function adText(description: string, looksEnglish: boolean): AdText {
  if (looksEnglish) return { description, textState: null }
  return { description, textState: "original", originalLanguage: LANGUAGE_NAMES[languageOf(description) ?? ""] }
}

export interface EnrichmentResult extends Partial<AdText> {
  salaryMin?: number | null
  salaryMax?: number | null
  currency?: string
  salaryPeriod?: string
  jobType?: string
  seniorityLevel?: string
  remote?: boolean
  closed?: boolean // the ad is gone, or takes no more applications
  checkedAt?: Date // Only set when the ad was identified or confirmed closed.
  enriched: boolean // false if nothing new was found
  problem?: string // why the page couldn't be read
  rateLimited?: boolean // the site wants fewer requests: no point in asking for the next page now
}

// What a page says, found without AI.
export function readAdHtml(html: string, url: string, logPrefix: string): EnrichmentResult {
  const { text, description: ownText } = readJobPage(html, url)
  if (text.length <= THIN_DESCRIPTION_LENGTH) {
    console.log(`${logPrefix} Only ${text.length} characters of text on the page: it probably needs JavaScript, or the request was blocked`)
    return { enriched: false }
  }
  const local = tryLocalExtraction(html, url, text)
  const known = local.confidence === "good" || ownText.length >= 250
  console.log(`${logPrefix} Read ${known ? "the ad" : "the whole page"} without AI: ${(known ? ownText : text).length} characters`)
  return {
    ...(known ? adText(ownText, local.looksEnglish) : { description: text, textState: "raw" as const }),
    salaryMin: local.salaryMin,
    salaryMax: local.salaryMax,
    currency: local.currency,
    salaryPeriod: local.salaryPeriod,
    jobType: local.jobType,
    seniorityLevel: local.seniorityLevel,
    remote: local.remote,
    enriched: true,
  }
}

export async function readAd(sourceUrl: string | null | undefined, logPrefix: string): Promise<EnrichmentResult> {
  if (!sourceUrl) return { enriched: false }
  try {
    const html = await fetchJobPage(sourceUrl)
    if (isClosed(html)) return { enriched: false, closed: true, checkedAt: new Date(), problem: "This listing is closed." }
    const result = readAdHtml(html, sourceUrl, logPrefix)
    if (result.enriched && result.textState !== "raw" && !isDescriptionThin(result.description)) {
      return { ...result, closed: false, checkedAt: new Date() }
    }
    return { ...result, problem: "The source did not return a readable job ad." }
  } catch (err) {
    const status = axios.isAxiosError(err) ? err.response?.status : undefined
    if (status === 404 || status === 410) return { enriched: false, closed: true, checkedAt: new Date(), problem: "The ad is no longer online." }
    const problem = err instanceof Error ? err.message : "The page couldn't be read"
    console.warn(`${logPrefix} Could not fetch job page:`, problem)
    return { enriched: false, problem, rateLimited: err instanceof RateLimitedError }
  }
}

// The columns a reading fills in. A salary is replaced as a whole: the
// amount, currency and period only make sense together.
export function enrichmentUpdate(result: EnrichmentResult) {
  const hasSalary = result.salaryMin != null || result.salaryMax != null
  return {
    description: result.description,
    textState: result.textState,
    originalLanguage: result.originalLanguage,
    ...(hasSalary && {
      salaryMin: result.salaryMin ?? null,
      salaryMax: result.salaryMax ?? null,
      currency: result.currency ?? null,
      salaryPeriod: result.salaryPeriod ?? null,
    }),
    jobType: result.jobType,
    seniorityLevel: result.seniorityLevel,
    remote: result.remote,
    closed: result.closed,
    lastCheckedAt: result.checkedAt,
  }
}

// A failed reread or page shell must not replace a usable ad or a snippet.
export async function saveAdReading(job: Job, result: EnrichmentResult): Promise<Job> {
  const currentEvidence = adEvidence(job)
  const nextEvidence = result.enriched && result.description
    ? adEvidence({ description: result.description, textState: result.textState ?? null })
    : "none"
  const replaceText = (nextEvidence === "full" && currentEvidence !== "full") ||
    (nextEvidence === "raw" && currentEvidence === "none")
  if (!replaceText && !result.checkedAt) return job

  const update = enrichmentUpdate(result)
  const salary = normalizeSalary({ min: job.salaryMin, max: job.salaryMax, currency: job.currency, period: job.salaryPeriod })
  const shouldRefreshSalary = !salary?.currency || salary.period !== job.salaryPeriod
  const data = replaceText ? update : {
    closed: result.closed,
    lastCheckedAt: result.checkedAt,
    remote: result.remote,
    ...(shouldRefreshSalary && {
      salaryMin: update.salaryMin,
      salaryMax: update.salaryMax,
      currency: update.currency,
      salaryPeriod: update.salaryPeriod,
    }),
  }
  await db.job.updateMany({
    where: {
      id: job.id,
      sourceUrl: job.sourceUrl,
      updatedAt: job.updatedAt,
    },
    data,
  })
  return await db.job.findUnique({ where: { id: job.id } }) ?? job
}

type UnfinishedJob = Pick<
  Job,
  "description" | "salaryMin" | "salaryMax" | "jobType" | "seniorityLevel" | "remote" | "requirements" | "responsibilities"
>

// What the AI picked out of a page's whole text. Facts already found stay as
// they are.
export function cleanedText(job: UnfinishedJob, extracted: ExtractedJob) {
  const description = extracted.description.trim()
  if (!description) throw new Error("the AI's answer had no text")
  const language = extracted.originalLanguage.trim()
  const translated = Boolean(language) && !/^(english|inglese|none|n\/a)$/i.test(language)
  // A small model often says it translated the ad when it didn't.
  const foreign = (languageOf(description) ?? "en") !== "en"
  const hasSalary = job.salaryMin !== null || job.salaryMax !== null
  return {
    ...(foreign
      ? { ...adText(description, false), originalDescription: null }
      : {
          description,
          textState: null,
          originalLanguage: translated ? language : null,
          originalDescription: translated ? extracted.originalDescription || null : null,
        }),
    ...(job.requirements.length === 0 && { requirements: extracted.requirements }),
    ...(job.responsibilities.length === 0 && { responsibilities: extracted.responsibilities }),
    ...(!hasSalary && checkedSalary(extracted, job.description)),
    ...(!job.jobType && { jobType: extracted.jobType || null }),
    ...(!job.seniorityLevel && { seniorityLevel: seniorityLabel(extracted.seniorityLevel) ?? null }),
    ...(job.remote === null && { remote: extracted.remote }),
  }
}

// Translating is all it's asked to do: together with filling in the ad's
// fields, a small model shortens the text or leaves it as it was.
export async function translateAd(text: string, ai: Pick<AiService, "generateText">): Promise<string> {
  const language = languageOf(text)
  for (let attempt = 0; attempt < 2; attempt++) {
    const answer = await ai.generateText(
      `Translate this job ad into English. Translate all of it, sentence by sentence, without leaving anything out, summarizing or adding anything. Keep the line breaks and lists, and leave names of companies, products and technologies as they are.\n\n<ad>\n${text}\n</ad>`,
      "You are a professional translator. Answer with the English translation only."
    )
    const translation = answer.replace(/^\s*<ad>\s*|\s*<\/ad>\s*$/g, "").trim()
    const translated = language === null || languageOf(translation) !== language
    if (translated && translation.length >= text.length * 0.5) return translation
  }
  throw new Error("The AI didn't translate the whole ad.")
}

export async function extractWithAi(text: string, originalKnown: boolean, ai: Pick<AiService, "generateRaw">): Promise<ExtractedJob> {
  const response = await ai.generateRaw(
    buildJobExtractionPrompt(text, originalKnown),
    "You are an expert at parsing job postings. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning."
  )
  return extractedJobSchema.parse(JSON.parse(extractJsonFromAiResponse(response)))
}

const inProgress = new Map<string, Promise<Job>>()

// Two tabs, or a page and a CV being written, share one translation.
export function finishJobText(job: Job, ai: Pick<AiService, "generateRaw" | "generateText">): Promise<Job> {
  if (!isTextUnfinished(job)) return Promise.resolve(job)
  const running = inProgress.get(job.id)
  if (running) return running
  const work = (async () => {
    let current = job
    const update = async (data: Prisma.JobUpdateInput) => {
      current = await db.job.update({ where: { id: job.id }, data })
    }
    if (current.textState === "raw") await update(cleanedText(current, await extractWithAi(current.description, false, ai)))
    if (current.textState === "original") {
      await update(
        languageOf(current.description) === "en"
          ? { textState: null, originalLanguage: null }
          : {
              description: await translateAd(current.description, ai),
              textState: null,
              originalLanguage: current.originalLanguage ?? "another language",
              originalDescription: current.description,
            }
      )
    }
    return current
  })().finally(() => inProgress.delete(job.id))
  inProgress.set(job.id, work)
  return work
}

// Scores a job. Text taken from a whole page is cleaned up in the same request;
// an ad in another language is scored as it is.
export async function scoreJob(
  job: Job,
  profile: FullProfile,
  ai: AiService
): Promise<{ analysis: Awaited<ReturnType<AiService["analyzeJobFit"]>>; text?: ReturnType<typeof cleanedText> }> {
  if (job.textState !== "raw") return { analysis: await ai.analyzeJobFit(job, profile) }
  const merged = await ai.enrichAndAnalyzeJob(job.description, profile)
  return {
    analysis: jobAnalysisSchema.parse(merged),
    ...(merged.description.trim() && { text: cleanedText(job, merged) }),
  }
}
