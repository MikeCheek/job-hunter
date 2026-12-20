import { createHash } from "crypto"
import axios from "axios"
import * as cheerio from "cheerio"
import type { JobSearchResult } from "@/lib/services/job-search"

const REQUEST_TIMEOUT = 15000

// Stable per-posting ID. Previously this was a truncated base64 of the URL,
// whose first 24 chars only ever covered "https://boards.gre…" — so every
// Greenhouse (or Lever, …) job collapsed onto the same ID and overwrote the
// last one. A hash of the full string is unique per posting.
export function makeId(key: string): string {
  return `custom-${createHash("sha1").update(key).digest("hex").slice(0, 24)}`
}

// Greenhouse returns job content as entity-encoded HTML; decode, then strip
// tags. Keeping it means enrichment doesn't need to re-scrape every page.
function htmlToText(html: string | undefined | null): string {
  if (!html) return ""
  const decoded = cheerio.load(`<div>${html}</div>`).text()
  return cheerio.load(`<div>${decoded}</div>`)("div").text().replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()
}

// Minimal shapes of the public ATS API responses (only fields read here).
interface GreenhouseJob {
  id?: number
  title?: string
  company_name?: string
  absolute_url?: string
  content?: string
  location?: { name?: string }
}
interface LeverPosting {
  id?: string
  text?: string
  hostedUrl?: string
  descriptionPlain?: string
  categories?: { location?: string }
}
interface SmartRecruitersPosting {
  id?: string
  name?: string
  location?: { city?: string; country?: string }
}

interface AtsResult {
  companyName: string
  results: JobSearchResult[]
}

async function tryGreenhouse(url: string): Promise<AtsResult | null> {
  // boards.greenhouse.io/<company> or a custom domain embedding the same
  // board — the slug is reliably the last non-empty path segment either
  // way for how Greenhouse structures these.
  const match = url.match(/greenhouse\.io\/([^/?#]+)/)
  if (!match) return null
  const slug = encodeURIComponent(decodeURIComponent(match[1]))

  const response = await axios.get(
    `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
    { timeout: REQUEST_TIMEOUT }
  )
  const jobs = response.data?.jobs
  if (!Array.isArray(jobs) || jobs.length === 0) return null

  const results: JobSearchResult[] = jobs.map((job: GreenhouseJob) => ({
    id: makeId(job.absolute_url || `${slug}-${job.id}`),
    title: job.title || "",
    company: job.company_name || slug,
    location: job.location?.name || "",
    description: htmlToText(job.content),
    url: job.absolute_url || url,
    source: "custom",
  }))

  return { companyName: slug, results }
}

async function tryLever(url: string): Promise<AtsResult | null> {
  // jobs.lever.co/<company>
  const match = url.match(/lever\.co\/([^/?#]+)/)
  if (!match) return null
  const slug = encodeURIComponent(decodeURIComponent(match[1]))

  const response = await axios.get(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
    timeout: REQUEST_TIMEOUT,
  })
  const jobs = response.data
  if (!Array.isArray(jobs) || jobs.length === 0) return null

  const results: JobSearchResult[] = jobs.map((job: LeverPosting) => ({
    id: makeId(job.hostedUrl || job.id || job.text || ""),
    title: job.text || "",
    company: slug,
    location: job.categories?.location || "",
    description: job.descriptionPlain || "",
    url: job.hostedUrl || url,
    source: "custom",
  }))

  return { companyName: slug, results }
}

async function trySmartRecruiters(url: string): Promise<AtsResult | null> {
  // careers.smartrecruiters.com/<company>
  const match = url.match(/smartrecruiters\.com\/([^/?#]+)/)
  if (!match) return null
  const slug = encodeURIComponent(decodeURIComponent(match[1]))

  const response = await axios.get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings`, {
    timeout: REQUEST_TIMEOUT,
  })
  const jobs = response.data?.content
  if (!Array.isArray(jobs) || jobs.length === 0) return null

  const results: JobSearchResult[] = jobs.map((job: SmartRecruitersPosting) => ({
    id: makeId(job.id ? `${slug}-${job.id}` : job.name || ""),
    title: job.name || "",
    company: slug,
    location: job.location?.city || job.location?.country || "",
    description: "",
    url: `https://careers.smartrecruiters.com/${slug}/${job.id}`,
    source: "custom",
  }))

  return { companyName: slug, results }
}

// Tries every known ATS platform in turn — returns null (not an error) if
// the URL doesn't match any of them, so the caller can fall through to
// generic scraping. Each platform's own query failing (network error,
// unexpected response shape) is treated the same way: fall through,
// rather than surfacing a hard error for a platform match that turned
// out not to actually work.
export async function tryKnownAtsPlatform(url: string): Promise<AtsResult | null> {
  const attempts = [tryGreenhouse, tryLever, trySmartRecruiters]
  for (const attempt of attempts) {
    try {
      const result = await attempt(url)
      if (result) return result
    } catch (err) {
      console.warn(`[ats-detection] Platform-specific attempt failed for ${url}:`, err instanceof Error ? err.message : err)
    }
  }
  return null
}
