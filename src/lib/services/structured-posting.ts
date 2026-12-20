import * as cheerio from "cheerio"
import { normalizePeriod, normalizeSalary, type Salary } from "@/lib/salary"
import { normalizeJobType } from "@/lib/services/job-search/normalize"

// Most career sites describe the ad to search engines in a "JobPosting" block
// (schema.org, JSON-LD). It's the ad itself, without the page around it.

export interface StructuredPosting {
  title: string
  company: string
  location: string
  description: string
  jobType?: string
  remote?: boolean
  salary?: Salary
  postedAt?: string
  validThrough?: string
}

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value)
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null ? [] : [value])
const text = (value: unknown): string => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "")
const number = (value: unknown): number | null => {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN
  return Number.isFinite(parsed) ? parsed : null
}

function postingsIn(value: unknown): Json[] {
  if (Array.isArray(value)) return value.flatMap(postingsIn)
  if (!isObject(value)) return []
  if (list(value["@type"]).includes("JobPosting")) return [value]
  return postingsIn(value["@graph"])
}

// Descriptions are HTML, sometimes escaped once more.
function plain(html: string): string {
  let content = html
  for (let i = 0; i < 2 && /<\/?[a-z][^>]*>|&(?:lt|amp|nbsp|#\d+);/i.test(content); i++) {
    const $ = cheerio.load(content)
    $("br").replaceWith("\n")
    $("p, li, div, ul, ol, h1, h2, h3, h4, h5, h6, tr").append("\n")
    content = $("body").text()
  }
  return content.replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim()
}

function placeOf(posting: Json): string {
  const places = list(posting.jobLocation).filter(isObject).map((place) => {
    const address = isObject(place.address) ? place.address : {}
    const country = isObject(address.addressCountry) ? address.addressCountry.name : address.addressCountry
    const parts = [address.addressLocality, address.addressRegion, country].map(text).filter(Boolean)
    return [...new Set(parts)].join(", ") || text(place.address)
  })
  return [...new Set(places.filter(Boolean))].slice(0, 3).join("; ")
}

function salaryOf(posting: Json): Salary | undefined {
  const base = posting.baseSalary
  if (!isObject(base)) return undefined
  const value = isObject(base.value) ? base.value : { value: base.value }
  const exact = number(value.value)
  return (
    normalizeSalary({
      min: number(value.minValue) ?? exact,
      max: number(value.maxValue) ?? exact,
      currency: text(base.currency) || text(value.currency),
      period: normalizePeriod(value.unitText ?? base.unitText),
    }) ?? undefined
  )
}

// Null unless the page describes exactly one job: a list of results does not
// say which one is meant.
export function structuredPosting(html: string): StructuredPosting | null {
  const $ = cheerio.load(html)
  const found = $('script[type="application/ld+json"]')
    .toArray()
    .flatMap((el) => {
      try {
        return postingsIn(JSON.parse($(el).text()))
      } catch {
        return []
      }
    })
  const different = new Map(found.map((posting) => [`${text(posting.title)}|${text(posting.description)}`, posting]))
  if (different.size !== 1) return null
  const posting = [...different.values()][0]

  const company = posting.hiringOrganization
  const result: StructuredPosting = {
    title: plain(text(posting.title)),
    company: plain(text(isObject(company) ? company.name : company)),
    location: placeOf(posting),
    description: typeof posting.description === "string" ? plain(posting.description) : "",
    jobType: list(posting.employmentType).map((type) => normalizeJobType(text(type))).find(Boolean) ?? undefined,
    remote: text(posting.jobLocationType).toUpperCase() === "TELECOMMUTE" || undefined,
    salary: salaryOf(posting),
    postedAt: Number.isNaN(Date.parse(text(posting.datePosted))) ? undefined : new Date(text(posting.datePosted)).toISOString(),
    validThrough: text(posting.validThrough) || undefined,
  }
  if (!result.title) return null

  // Sites that change the ad without loading a new page can leave the previous
  // one's data behind: the page itself has to mention this job.
  $("script, style, noscript").remove()
  const squash = (value: string) => value.toLowerCase().replace(/\s+/g, " ")
  const visible = squash(`${$("title").text()} ${$("body").text()}`)
  if (visible.length > 500 && !visible.includes(squash(result.title))) return null
  return result
}
