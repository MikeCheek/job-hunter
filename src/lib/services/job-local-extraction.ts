import * as cheerio from "cheerio"
import type { CheerioAPI } from "cheerio"
import { parseSalary } from "@/lib/salary"
import { normalizeJobType } from "@/lib/services/job-search"
import { readJobPage } from "@/lib/services/job-page"

export interface LocalExtractionResult {
  description: string
  salaryMin?: number
  salaryMax?: number
  currency?: string
  salaryPeriod?: string
  jobType?: string
  seniorityLevel?: string
  remote?: boolean
  looksEnglish: boolean
  confidence: "good" | "partial" | "none"
}

const MIN_GOOD_DESCRIPTION_LENGTH = 250

// A crude but dependency-free English check: ratio of very common English
// stopwords to total words. Good enough to decide "does this need
// translation" without pulling in a language-detection library — we only
// need a coarse signal here, since anything ambiguous falls through to
// the AI path anyway (which handles translation properly).
export function looksLikeEnglish(text: string): boolean {
  const sample = text.slice(0, 2000).toLowerCase()
  const words = sample.split(/\s+/).filter(Boolean)
  if (words.length < 20) return true // too short to judge, don't force AI over it
  const stopwords = new Set([
    "the", "and", "for", "with", "you", "your", "our", "are", "this",
    "that", "will", "have", "from",
  ])
  const matches = words.filter((w) => stopwords.has(w)).length
  return matches / words.length > 0.03
}

// Plain "contract" or "internship" in a text usually means something else
// ("contract negotiation", "a previous internship").
export function detectJobType(text: string, title = ""): string | undefined {
  const lower = text.toLowerCase()
  if (/\bintern(?:ship)?\b|\bstage\b/i.test(title)) return "internship"
  if (/\bfull[\s-]?time\b|\btempo pieno\b/.test(lower)) return "full-time"
  if (/\bpart[\s-]?time\b/.test(lower)) return "part-time"
  if (/\bcontractor\b|\bfreelancer?\b|\bfixed[\s-]term\b|\bcontract (?:role|position|basis|job|work)\b|\b\d+[\s-]months? contract\b/.test(lower)) return "contract"
  if (/\b(?:this|our|paid|summer) internship\b|\binternship (?:program|position|role)\b/.test(lower)) return "internship"
  return undefined
}

const SENIORITY_WORDS: Array<[RegExp, string]> = [
  [/\bintern(?:ship)?\b/i, "Internship"],
  [/\b(?:entry[\s-]?level|junior|jr|graduate)\b/i, "Entry level"],
  [/\bmid[\s-]?senior\b/i, "Mid-Senior level"],
  [/\b(?:senior|sr|lead|principal|staff)\b/i, "Senior"],
  [/\b(?:director|head of)\b/i, "Director"],
  [/\b(?:vp|vice president|chief|cto|ceo|cfo|coo)\b/i, "Executive"],
  [/\bassociate\b/i, "Associate"],
]

// The level of the job itself. It's read from a labeled field, the title, or a
// sentence that says who they are looking for; a "senior manager" mentioned
// elsewhere in the text is somebody else.
export function detectSeniority(text: string, title = ""): string | undefined {
  const labeled = text.match(/seniority level[:\s]+([a-z\s-]+?)(?:\n|employment type|$)/i)
  if (labeled) {
    const val = labeled[1].trim()
    if (val.length > 0 && val.length < 40 && !/not applicable/i.test(val)) return val
  }
  const fromTitle = SENIORITY_WORDS.find(([re]) => re.test(title))
  if (fromTitle) return fromTitle[1]

  const wanted = text.match(
    /\b(?:looking for|seeking|hiring|searching for|recruiting|join us as|as)\s+(?:an?|our(?: next)?)\s+((?:[\w-]+\s+){0,2}[\w-]+)/i
  )?.[1]
  const level = wanted && SENIORITY_WORDS.find(([re]) => re.test(wanted))
  if (level) return level[1]
  return /\bentry[\s-]level (?:role|position|job)\b/i.test(text) ? "Entry level" : undefined
}

const NOT_REMOTE = [
  /\b(?:not|no|non|isn't|without|never)\b[^.!?\n]{0,40}\bremot(?:e|ely|o)\b/i,
  /\bremote(?:\s+(?:work|working|position|option|job))?\s+(?:is|are)\s+(?:not|un)/i,
  /\bremote(?:\s+\w+)?:\s*no\b/i,
]
const FULLY_REMOTE =
  /\b(?:fully|100%|completely|entirely|full|totally)[\s-]+remote(?:ly)?\b|\bremote[\s-](?:first|only)\b|\b(?:completamente|interamente) (?:da|in) remoto\b|\bfull remote\b/i
const PARTLY_REMOTE =
  /\bhybrid\b|\bibrid[oa]\b|\bremot(?:e|ely|o)\b[^.!?\n]{0,25}\b(?:days?|giorn[io])\b|\b(?:days?|giorn[io])\b[^.!?\n]{0,25}\bremot(?:e|ely|o)\b/i
const REMOTE =
  /\bremote(?:ly)?[\s-]+(?:work|working|position|role|job|opportunity|contract|within|from|across|in|eligible|friendly)\b|\b(?:work|working|lavorare|lavoro)\s+(?:remotely|remote|from home|from anywhere|da remoto)\b|\bda remoto\b|\bhome[\s-]based\b|\((?:[^)]*\b)?remote\b[^)]*\)|\bremote:\s*yes\b|(?:^|\n)\s*(?:location:\s*)?remote\b\s*(?:$|\n|[-–,(|])|\b(?:is|are) remote\b/i

// True only for jobs that can be done remotely: not for hybrid ones, not for
// "no remote work", and not for "remote servers" or "remote sensing".
export function remoteEvidence(text: string, title = "", location = ""): boolean | undefined {
  const all = `${title}\n${location}\n${text}`
  if (NOT_REMOTE.some((re) => re.test(all))) return false
  if (FULLY_REMOTE.test(all)) return true
  if (PARTLY_REMOTE.test(all) || /\b(?:on-site only|onsite only|in-office only)\b/i.test(all)) return false
  if (/^\s*remote\b|\bremote\s*$/i.test(location) ||
    /\(remote\)|(?:^|[-|,])\s*remote(?:\s*[-|,]|\s*$)/i.test(title) || REMOTE.test(text)) return true
  return undefined
}

export function detectRemote(text: string, title = "", location = ""): boolean {
  return remoteEvidence(text, title, location) === true
}

// LinkedIn lists the level and the type beside the description, as labels.
function linkedInCriteria($: CheerioAPI): { seniority?: string; jobType?: string } {
  const found: { seniority?: string; jobType?: string } = {}
  $(".description__job-criteria-item").each((_, el) => {
    const label = $(el).find(".description__job-criteria-subheader").text().trim().toLowerCase()
    const value = $(el).find(".description__job-criteria-text").text().trim()
    if (!value || /not applicable/i.test(value)) return
    if (/seniority/.test(label)) found.seniority = value
    if (/employment/.test(label)) found.jobType = normalizeJobType(value) ?? undefined
  })
  return found
}

// Attempts extraction using only local parsing — no AI call. Returns
// confidence "good" when the result is complete enough to skip AI
// entirely, "partial" when some fields were found but not enough to be
// confident, "none" when nothing usable was found at all.
export function tryLocalExtraction(html: string, sourceUrl: string, fallbackBodyText: string): LocalExtractionResult {
  const $ = cheerio.load(html)
  const page = readJobPage(html, sourceUrl)
  const { description, posting, location } = page

  const searchText = description || fallbackBodyText
  const title = page.title || $("h1").first().text().trim()
  const criteria = linkedInCriteria($)
  const salary = posting?.salary ?? parseSalary(searchText)
  const jobType = criteria.jobType ?? posting?.jobType ?? detectJobType(searchText, title)
  const seniorityLevel = criteria.seniority ?? detectSeniority(searchText, title)
  const remote = posting?.remote ?? remoteEvidence(searchText, title, location)
  const looksEnglish = looksLikeEnglish(description || fallbackBodyText)

  const hasGoodDescription = description.length >= MIN_GOOD_DESCRIPTION_LENGTH
  const foundAnything = Boolean(salary || jobType || seniorityLevel)

  let confidence: LocalExtractionResult["confidence"] = "none"
  if (hasGoodDescription && looksEnglish) confidence = "good"
  else if (hasGoodDescription || foundAnything) confidence = "partial"

  return {
    description,
    salaryMin: salary?.min ?? undefined,
    salaryMax: salary?.max ?? undefined,
    currency: salary?.currency ?? undefined,
    salaryPeriod: salary?.period,
    jobType,
    seniorityLevel,
    remote,
    looksEnglish,
    confidence,
  }
}
