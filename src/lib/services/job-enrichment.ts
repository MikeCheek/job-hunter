import axios from "axios"
import * as cheerio from "cheerio"
import { AiService } from "@/lib/ai"
import { extractedJobSchema, type ExtractedJob } from "@/lib/ai/schemas/extracted-job"
import { buildJobExtractionPrompt } from "@/lib/ai/prompts/job-extraction"

export const THIN_DESCRIPTION_LENGTH = 100

export function isDescriptionThin(description: string | null | undefined): boolean {
  return (
    !description ||
    description.length < THIN_DESCRIPTION_LENGTH ||
    description.trim() === "No description available"
  )
}

async function fetchRawPageText(sourceUrl: string): Promise<string> {
  const response = await axios.get(sourceUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    },
    timeout: 15000,
  })
  const $ = cheerio.load(response.data)
  $("script, style, nav, header, footer, noscript, svg, iframe").remove()
  return $("body").text().replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 15000)
}

export interface EnrichmentResult {
  description: string
  requirements?: string[]
  responsibilities?: string[]
  salaryMin?: number | null
  salaryMax?: number | null
  jobType?: string
  seniorityLevel?: string
  remote?: boolean
  originalLanguage?: string
  originalDescription?: string
  enriched: boolean // true if this came from a real fetch (raw or AI-cleaned), false if nothing changed
}

// Fetches the job's full page and, when an AI provider is available, runs
// it through extraction to get a clean description plus structured fields
// (salary, job type, seniority level) — turning a page full of cookie
// banners, login walls, and "Similar jobs" sidebars into something usable.
// Without AI configured, falls back to just the raw page text — still an
// improvement over a thin snippet, just not cleaned up.
export async function enrichJobDescription(
  sourceUrl: string | null | undefined,
  currentDescription: string | null | undefined,
  aiService: AiService | null,
  logPrefix: string
): Promise<EnrichmentResult> {
  if (!sourceUrl) {
    console.log(`${logPrefix} No sourceUrl — cannot enrich`)
    return { description: currentDescription || "", enriched: false }
  }

  let rawText: string
  try {
    rawText = await fetchRawPageText(sourceUrl)
  } catch (err) {
    console.warn(`${logPrefix} Could not fetch job page:`, err instanceof Error ? err.message : err)
    return { description: currentDescription || "", enriched: false }
  }

  if (rawText.length <= THIN_DESCRIPTION_LENGTH) {
    console.log(`${logPrefix} Fetched page but extracted text was also too short (${rawText.length} chars) — likely requires JavaScript or blocked the request`)
    return { description: currentDescription || "", enriched: false }
  }

  if (!aiService) {
    console.log(`${logPrefix} No AI provider available — using raw page text (${rawText.length} chars) without AI cleanup`)
    return { description: rawText, enriched: true }
  }

  try {
    const prompt = buildJobExtractionPrompt(rawText)
    const response = await (aiService as any).callProvider(
      prompt,
      "You are an expert at parsing job postings. Always respond with valid JSON only. Never add commentary.",
      0.2,
      4096
    )
    const jsonMatch = response.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
    const jsonStr = jsonMatch ? jsonMatch[1].trim() : (response.match(/\{[\s\S]*\}/)?.[0] ?? response.trim())
    const extracted: ExtractedJob = extractedJobSchema.parse(JSON.parse(jsonStr))

    console.log(
      `${logPrefix} AI-cleaned description: ${currentDescription?.length ?? 0} -> ${extracted.description.length || rawText.length} chars, seniorityLevel=${extracted.seniorityLevel || "n/a"}, salary=${extracted.salaryMin ?? "n/a"}-${extracted.salaryMax ?? "n/a"}, originalLanguage=${extracted.originalLanguage || "English"}`
    )

    return {
      description: extracted.description || rawText,
      requirements: extracted.requirements.length > 0 ? extracted.requirements : undefined,
      responsibilities: extracted.responsibilities.length > 0 ? extracted.responsibilities : undefined,
      salaryMin: extracted.salaryMin ?? undefined,
      salaryMax: extracted.salaryMax ?? undefined,
      jobType: extracted.jobType || undefined,
      seniorityLevel: extracted.seniorityLevel || undefined,
      remote: extracted.remote,
      originalLanguage: extracted.originalLanguage || undefined,
      originalDescription: extracted.originalDescription || undefined,
      enriched: true,
    }
  } catch (err) {
    console.warn(`${logPrefix} AI extraction failed, using raw page text instead:`, err instanceof Error ? err.message : err)
    return { description: rawText, enriched: true }
  }
}

// Runs enrichment across multiple jobs with limited concurrency, so a
// search returning many results doesn't fire off dozens of simultaneous
// requests at once (worse for rate limits / anti-bot detection, and just
// generally impolite to the target site).
export async function enrichManyWithConcurrencyLimit<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>
): Promise<void> {
  let index = 0
  async function worker() {
    while (index < items.length) {
      const current = items[index++]
      await fn(current)
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()))
}
