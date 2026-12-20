import { createHash } from "crypto"
import { isAiJobsBoard } from "@/lib/services/job-search/job-id"
import * as cheerio from "cheerio"
import { AiService } from "@/lib/ai"
import { jobListingsSchema, type JobListingsResult } from "@/lib/ai/schemas/job-listings"
import { buildJobListingsPrompt } from "@/lib/ai/prompts/job-listings"
import { extractJsonFromAiResponse } from "@/lib/ai/json-extraction"
import { tryKnownAtsPlatform } from "@/lib/services/ats-detection"
import { fetchRenderedHtml } from "@/lib/services/headless-fetch"
import type { JobSearchResult } from "@/lib/services/job-search"
import { safeGet } from "@/lib/net/safe-fetch"

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"

// A second, different-looking request profile to retry with if the first
// attempt got blocked or returned suspiciously little — some sites block
// specifically on a missing Referer/Accept-Language rather than needing
// real JS execution, so this is worth trying before reaching for a full
// browser.
const ALT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"

const MIN_CONTENT_LENGTH = 100
const MIN_LINK_COUNT = 3

function defaultHeaders() {
  return { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml" }
}

function altHeaders(url: string) {
  return {
    "User-Agent": ALT_USER_AGENT,
    Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
    Referer: new URL(url).origin,
  }
}

function contentQuality(html: string): { text: string; textLength: number; linkCount: number } {
  const $ = cheerio.load(html)
  $("script, style, nav, footer, noscript, svg, iframe").remove()
  const text = $("body").text().replace(/\s+/g, " ").trim()
  const linkCount = $("a[href]").length
  return { text, textLength: text.length, linkCount }
}

function looksGoodEnough(quality: { textLength: number; linkCount: number }): boolean {
  return quality.textLength >= MIN_CONTENT_LENGTH && quality.linkCount >= MIN_LINK_COUNT
}

// Tries progressively more expensive techniques until one returns
// content that actually looks like a real listings page: plain fetch,
// then a different header profile (covers simple UA/Referer-based
// blocking), then full headless rendering as the last resort for pages
// that genuinely need JavaScript to show anything. Returns null only if
// every tier failed.
async function fetchHtmlWithFallback(url: string): Promise<{ html: string; via: string } | null> {
  try {
    const response = await safeGet(url, { headers: defaultHeaders(), timeout: 15000 })
    const quality = contentQuality(response.data)
    if (looksGoodEnough(quality)) return { html: response.data, via: "default" }
  } catch (err) {
    console.log(`[job-source-fetch] Default fetch failed for ${url}, trying alternate headers:`, err instanceof Error ? err.message : err)
  }

  try {
    const response = await safeGet(url, { headers: altHeaders(url), timeout: 15000 })
    const quality = contentQuality(response.data)
    if (looksGoodEnough(quality)) return { html: response.data, via: "alt-headers" }
  } catch (err) {
    console.log(`[job-source-fetch] Alternate-header fetch failed for ${url}, trying headless rendering:`, err instanceof Error ? err.message : err)
  }

  const rendered = await fetchRenderedHtml(url)
  if (rendered) {
    const quality = contentQuality(rendered)
    if (looksGoodEnough(quality)) return { html: rendered, via: "headless" }
  }

  return null
}

export interface FetchTestResult {
  ok: boolean
  reason?: string
  previewTextLength?: number
  via?: string
}

// A quick, cheap reachability check — used before actually registering a
// source, so the user gets immediate feedback rather than only finding
// out something's wrong after already saving it. Doesn't run AI at all.
// Checks known ATS platforms first (their APIs are a much stronger
// reachability signal than scraped text ever could be), then falls
// through to the same tiered HTML fallback used for real extraction.
export async function testJobSourceUrl(url: string): Promise<FetchTestResult> {
  try {
    const ats = await tryKnownAtsPlatform(url)
    if (ats) {
      return { ok: true, previewTextLength: ats.results.length, via: `${ats.companyName}-ats-api` }
    }
  } catch (err) {
    console.log(`[job-source-fetch] ATS platform check failed for ${url}, falling through to generic fetch:`, err instanceof Error ? err.message : err)
  }

  const result = await fetchHtmlWithFallback(url)
  if (!result) {
    return {
      ok: false,
      reason: "Couldn't get real content from this page even after trying alternate request headers and headless rendering — it may be blocking automated requests entirely, or require interaction (like a login) to show listings.",
    }
  }

  const quality = contentQuality(result.html)
  return { ok: true, previewTextLength: quality.textLength, via: result.via }
}

// Converts HTML to text with links preserved in [text](url) form,
// resolving relative URLs against the source page so every extracted
// link is a real, absolute, followable URL.
function htmlToTextWithLinks(html: string, baseUrl: string): string {
  const $ = cheerio.load(html)
  $("script, style, nav, footer, noscript, svg, iframe").remove()

  $("a[href]").each((_, el) => {
    const $el = $(el)
    const href = $el.attr("href") || ""
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) return
    let absolute: string
    try {
      absolute = new URL(href, baseUrl).toString()
    } catch {
      return
    }
    const text = $el.text().trim()
    if (text) $el.replaceWith(`[${text}](${absolute})`)
  })

  return $("body").text().replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 12000)
}

export interface ExtractedListings {
  companyName: string
  results: JobSearchResult[]
  notes: string[]
}

// Fetches a job source page and extracts the individual postings on it.
// Known ATS platforms (Greenhouse, Lever, SmartRecruiters) are checked
// first and queried directly via their public JSON APIs — no AI call
// needed, since that data is already structured and far more reliable
// than scraping. For anything else, falls through to the tiered fetch
// (plain -> alt headers -> headless) and AI-based extraction, since an
// arbitrary company page has no predictable DOM structure to target with
// CSS selectors the way LinkedIn/Indeed's search results can be.
export async function extractJobListings(sourceUrl: string, aiService: AiService | null): Promise<ExtractedListings> {
  const ats = await tryKnownAtsPlatform(sourceUrl).catch((err) => {
    console.log(`[job-source-fetch] ATS platform extraction failed for ${sourceUrl}, falling through to AI-based extraction:`, err instanceof Error ? err.message : err)
    return null
  })
  if (ats) {
    return { companyName: ats.companyName, results: ats.results, notes: [] }
  }

  if (!aiService) {
    throw new Error(
      "This page isn't a supported ATS (Greenhouse, Lever, SmartRecruiters), so extracting its listings needs an AI provider — configure one in Settings and make sure OPENROUTER_API_KEY is set (or the local model server is reachable)."
    )
  }

  const fetched = await fetchHtmlWithFallback(sourceUrl)
  if (!fetched) {
    throw new Error(
      "Couldn't get real content from this page even after trying alternate request headers and headless rendering."
    )
  }

  const pageText = htmlToTextWithLinks(fetched.html, sourceUrl)
  const prompt = buildJobListingsPrompt(pageText, sourceUrl)
  const systemPrompt = "You are an expert at parsing job listing pages. Respond directly with the JSON object only — no chain-of-thought, no extended reasoning, no commentary before or after."

  // openrouter/free (the Free Models Router) selects a different
  // underlying model per request — a transient failure (empty content, a
  // smaller model producing invalid JSON) has a real chance of succeeding
  // on retry against a different model, unlike retrying against a fixed
  // model where the same failure would likely just repeat.
  let parsed: JobListingsResult | null = null
  let lastError: unknown = null
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await aiService.generateRaw(prompt, systemPrompt)
      const jsonStr = extractJsonFromAiResponse(response)
      parsed = jobListingsSchema.parse(JSON.parse(jsonStr))
      break
    } catch (err) {
      lastError = err
      console.warn(`[job-listings-fetch] Extraction attempt ${attempt + 1} failed:`, err instanceof Error ? err.message : err)
    }
  }
  if (!parsed) {
    throw lastError instanceof Error ? lastError : new Error("Failed to extract listings after retrying")
  }

  const isAggregator = isAiJobsBoard(sourceUrl)
  const results: JobSearchResult[] = parsed.listings
    .filter((l) => l.title && l.url)
    .map((l) => ({
      id: `custom-${createHash("sha1").update(`${l.title}|${l.company}|${l.url}`).digest("hex").slice(0, 24)}`,
      title: l.title,
      company: isAggregator
        ? (l.company && !/^AIJobs\.ai$/i.test(l.company.trim()) ? l.company : "Unknown company")
        : l.company || parsed.companyName || "",
      location: l.location || "",
      description: "", // intentionally thin — full detail extraction happens later via the enrichment pipeline
      url: l.url,
      source: "custom",
    }))

  return { companyName: parsed.companyName, results, notes: parsed.notes }
}
