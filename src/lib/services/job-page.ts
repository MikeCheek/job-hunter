import * as cheerio from "cheerio"
import type { CheerioAPI } from "cheerio"
import axios from "axios"
import { formatSalary } from "@/lib/salary"
import { safeGet } from "@/lib/net/safe-fetch"
import { structuredPosting, type StructuredPosting } from "@/lib/services/structured-posting"

const MAX_PAGE_TEXT = 15_000
const RETRY_DELAYS_MS = [4_000, 12_000]
const MIN_OWN_DESCRIPTION = 250

// The site asked for fewer requests, and still does after waiting.
export class RateLimitedError extends Error {
  constructor(readonly site: string) {
    super(`${site} is limiting how many pages can be read right now. Try again in a few minutes.`)
  }
}

export async function fetchJobPage(url: string, delays = RETRY_DELAYS_MS): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const { data } = await safeGet(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        },
        timeout: 15000,
      })
      return data
    } catch (err) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined
      // 999 is LinkedIn's own "too many requests".
      if (status !== 429 && status !== 999) throw err
      if (attempt >= delays.length) {
        throw new RateLimitedError(/(^|\.)linkedin\.com$/.test(new URL(url).hostname) ? "LinkedIn" : new URL(url).hostname)
      }
      await new Promise((resolve) => setTimeout(resolve, delays[attempt]))
    }
  }
}

// Text with its line breaks: .text() alone glues list items and paragraphs
// together.
function textOf($: CheerioAPI, selector: string): string {
  const el = $(selector).first().clone()
  el.find("br").replaceWith("\n")
  el.find("p, li, div, ul, ol, h1, h2, h3, h4, h5, h6, tr").append("\n")
  return tidy(el.text())
}

const tidy = (text: string) =>
  text.replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim()

// The posting's own text on sites whose layout is known, or "".
export function postingDescription($: CheerioAPI, url: string): string {
  if (url.includes("linkedin.com")) {
    return (
      textOf($, ".show-more-less-html__markup") ||
      textOf($, ".description__text") ||
      // Signed in, the page is built differently.
      textOf($, "#job-details, .jobs-description__content, .jobs-box__html-content")
    )
  }
  if (url.includes("indeed.com")) return textOf($, "#jobDescriptionText, .jobsearch-jobDescriptionText")
  return ""
}

const OTHER_POSTINGS = [
  "aside",
  ...["similar-job", "similarjob", "similar_job", "related-job", "relatedjob", "recommended-job", "people-also-viewed", "right-rail"].map(
    (name) => `[class*="${name}" i]`
  ),
].join(", ")

export interface JobPage {
  // What the posting says. Job pages also list other companies' jobs, with
  // their salaries and requirements; those are left out.
  text: string
  // The description by itself, where the page says which part it is.
  description: string
  // "" when the page doesn't mark them.
  title: string
  company: string
  location: string
  posting: StructuredPosting | null
}

// The ad is still online but takes no more applications.
export function isClosed(html: string): boolean {
  const $ = cheerio.load(html)
  if ($("[class*='closed-job']").length > 0) return true
  const posting = structuredPosting(html)
  return Boolean(posting?.validThrough && Date.parse(posting.validThrough) < Date.now())
}

const TITLE = ".top-card-layout__title, .topcard__title, .job-details-jobs-unified-top-card__job-title, .jobsearch-JobInfoHeader-title"
const COMPANY = ".topcard__org-name-link, .job-details-jobs-unified-top-card__company-name, [data-testid='inlineHeader-companyName']"
const LOCATION = ".topcard__flavor--bullet, [data-testid='inlineHeader-companyLocation']"

export function readJobPage(html: string, url: string): JobPage {
  const posting = structuredPosting(html)
  const $ = cheerio.load(html)
  $("script, style, nav, noscript, svg, iframe").remove()
  const layout = postingDescription($, url)
  const description = layout.length >= MIN_OWN_DESCRIPTION ? layout : posting?.description || layout
  // Indeed adds " - job post" to the title.
  const title = textOf($, TITLE).replace(/\s+-\s+job post$/i, "") || posting?.title || ""
  const company = textOf($, COMPANY) || posting?.company || ""
  const location = textOf($, LOCATION) || posting?.location || ""
  if (description.length >= MIN_OWN_DESCRIPTION) {
    const facts = [
      ".compensation__salary, #salaryInfoAndJobType",
      ".description__job-criteria-list",
    ].map((selector) => textOf($, selector))
    const pay = posting?.salary && formatSalary({
      salaryMin: posting.salary.min,
      salaryMax: posting.salary.max,
      currency: posting.salary.currency,
      salaryPeriod: posting.salary.period,
    })
    return {
      text: [title, company, location, pay, ...facts, description].filter(Boolean).join("\n").slice(0, MAX_PAGE_TEXT),
      description,
      title,
      company,
      location,
      posting,
    }
  }
  $("header, footer").remove()
  $(OTHER_POSTINGS).remove()
  return { text: textOf($, "body").slice(0, MAX_PAGE_TEXT), description, title, company, location, posting }
}
