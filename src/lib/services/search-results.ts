import type { Job, JobAnalysis, ResearchTask } from "@prisma/client"
import { db } from "@/lib/db"
import { countryName, listedCountryCodes, withoutCountry } from "@/lib/locations"
import { formatSalary, normalizeCurrency, normalizePeriod, normalizeSalary } from "@/lib/salary"
import { matchedKeywords, searchTargets } from "@/lib/search-targets"
import { adEvidence } from "@/lib/services/job-enrichment"
import { indeedDomainOf, indeedSearchUrl } from "@/lib/services/job-search/indeed-url"
import { remoteEvidence as detectRemoteEvidence } from "@/lib/services/job-local-extraction"
import type { SearchCoverage } from "@/lib/services/research-task"

import { canonicalPostingUrl, isAiJobsBoard } from "@/lib/services/job-search/job-id"
import {
  AVAILABILITY_LABELS, REMOTE_LABELS, SCORE_EVIDENCE_LABELS, TEXT_EVIDENCE_LABELS,
} from "@/lib/research-findings"

const SOURCE_NAMES: Record<string, string> = { linkedin: "LinkedIn", adzuna: "Adzuna", indeed: "Indeed", custom: "My Job Sources", manual: "Added by you" }

export interface SearchFinding {
  id: string
  title: string
  company: string | null
  location: string | null
  country: string | null
  countries: string[]
  countryEvidence: "listed" | "stored" | "unknown"
  outsideTargetCountries: boolean
  source: string
  sourceName: string
  url: string | null
  salary: string | null
  salaryMin: number | null
  salaryMax: number | null
  salaryCurrency: string | null
  salaryPeriod: string | null
  salaryNeedsReview: boolean
  jobType: string | null
  remote: boolean | null
  remoteEvidence: keyof typeof REMOTE_LABELS
  postedDate: Date | null
  lastSeenAt: Date | null
  lastCheckedAt: Date | null
  availability: keyof typeof AVAILABILITY_LABELS
  text: keyof typeof TEXT_EVIDENCE_LABELS
  closed: boolean
  matchesKeywords: boolean
  titleMatches: string[]
  textMatches: string[]
  combinedMatches: string[]
  score: number | null
  scoreEvidence: keyof typeof SCORE_EVIDENCE_LABELS | null
  alternateListings: { id: string; sourceName: string }[]
  possibleReposts: string[]
}

export interface SearchResults {
  id: string
  status: string
  stage: string | null
  createdAt: Date
  keywords: string[]
  locations: string[]
  sources: string[]
  error: string | null
  coverage: SearchCoverage[]
  jobs: SearchFinding[]
  indeedLinks: Array<{ label: string; url: string }>
}

function hostname(value: string | null): string | null {
  try {
    return value ? new URL(value).hostname.replace(/^www\./, "") : null
  } catch {
    return null
  }
}

type FindingJob = Job & {
  analysis: (Pick<JobAnalysis, "matchScore"> & Partial<Pick<JobAnalysis, "scoreEvidence">>) | null
  jobSource?: { name: string; url: string } | null
}

export function toFinding(job: FindingJob, keywords: string[]): SearchFinding {
  const text = adEvidence(job)
  const host = hostname(job.sourceUrl) ?? hostname(job.jobSource?.url ?? null)
  const board = job.source === "custom" && (isAiJobsBoard(job.sourceUrl) || isAiJobsBoard(job.jobSource?.url)) ? "AIJobs.ai" : null
  const company = job.company.trim()
  const countryNames = listedCountryCodes(job.location).map(countryName)
  const countries = countryNames.length > 0 ? countryNames : job.country ? [countryName(job.country)] : []
  const salaryCurrency = normalizeCurrency(job.currency)
  const salaryPeriod = normalizePeriod(job.salaryPeriod)
  const claimedSalary = job.salaryMin != null || job.salaryMax != null
  const checkedSalary = normalizeSalary({ min: job.salaryMin, max: job.salaryMax, currency: salaryCurrency, period: salaryPeriod })
  const hasVerifiedSalary = checkedSalary !== null && salaryCurrency !== null && checkedSalary.period === salaryPeriod &&
    checkedSalary.min === job.salaryMin && checkedSalary.max === job.salaryMax
  const salaryNeedsReview = claimedSalary && !hasVerifiedSalary
  const adRemote = text === "full" || text === "beginning"
    ? detectRemoteEvidence(`${job.description} ${job.originalDescription ?? ""}`)
    : undefined
  const listingRemote = detectRemoteEvidence("", job.title, job.location ?? "")
  const remoteEvidence = text === "full" && adRemote === false ? "no"
    : text === "full" && adRemote === true ? "ad"
    : text === "beginning" && adRemote === true ? "beginning"
    : listingRemote === true ? "title"
    : text === "full" && job.remote === true ? "ad"
    : "unknown"
  const titleMatches = matchedKeywords({ title: job.title, description: "" }, keywords)
  const textMatches = text === "full" || text === "beginning"
    ? matchedKeywords({ title: "", description: `${job.description} ${job.originalDescription ?? ""}` }, keywords)
    : []
  // A phrase can also match across the title and the description.
  const anyMatches = text === "full" || text === "beginning"
    ? matchedKeywords({ title: job.title, description: `${job.description} ${job.originalDescription ?? ""}` }, keywords)
    : titleMatches
  const basis = job.analysis?.scoreEvidence

  return {
    id: job.id,
    title: job.title,
    company: !company || /^(?:unknown(?: company)?|my website|not stated|undisclosed)$/i.test(company) || (board && board.toLowerCase() === company.toLowerCase()) ? null : company,
    location: job.location || null,
    country: countries.length === 1 ? countries[0] : null,
    countries,
    countryEvidence: countryNames.length > 0 ? "listed" : countries.length ? "stored" : "unknown",
    outsideTargetCountries: false,
    source: job.source,
    sourceName: board ?? (job.source === "custom" ? job.jobSource?.name || host || SOURCE_NAMES.custom : SOURCE_NAMES[job.source] ?? job.source),
    url: job.sourceUrl || null,
    salary: salaryNeedsReview ? null : formatSalary(job),
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency,
    salaryPeriod,
    salaryNeedsReview,
    jobType: job.jobType,
    remote: remoteEvidence === "ad" ? true : remoteEvidence === "no" ? false : null,
    remoteEvidence,
    postedDate: job.postedDate,
    lastSeenAt: job.lastSeenAt,
    lastCheckedAt: job.lastCheckedAt ?? null,
    availability: job.closed ? "closed" : job.lastCheckedAt ? "open" : "unverified",
    text,
    closed: job.closed,
    matchesKeywords: anyMatches.length > 0,
    titleMatches,
    textMatches,
    combinedMatches: anyMatches.filter((match) => !titleMatches.includes(match) && !textMatches.includes(match)),
    score: job.analysis ? Math.round(job.analysis.matchScore) : null,
    scoreEvidence: !job.analysis ? null : basis === "full" || basis === "raw" || basis === "beginning" ? basis
      : text === "beginning" ? "beginning" : "unknown",
    alternateListings: [],
    possibleReposts: [],
  }
}

// Indeed can't be searched by apps, but each of its countries can be opened.
export function indeedLinks(
  task: Pick<ResearchTask, "keywords" | "locations" | "jobType" | "remote">,
  home: string | null | undefined,
  defaultDomain: string | null | undefined
) {
  return searchTargets(task.locations, home).flatMap((target) => {
    const domain = target.country ? indeedDomainOf(target.country) : defaultDomain
    if (!domain) return []
    const wholeCountry = target.country !== null && target.location === countryName(target.country)
    return task.keywords.map((keywords) => ({
      label: task.keywords.length > 1 ? `${target.label}: ${keywords}` : target.label,
      url: indeedSearchUrl({
        keywords,
        // Each site searches its whole country by itself.
        location: wholeCountry ? undefined : target.location,
        jobType: task.jobType,
        remote: task.remote || target.remoteOnly,
        indeedDomain: domain,
      }),
    }))
  })
}

const order = (job: SearchFinding) => Number(job.availability !== "closed") * 2 + Number(job.matchesKeywords)
const evidenceRank = (job: SearchFinding) => job.scoreEvidence === "full" ? 2 : job.text === "full" ? 1 : 0
const identity = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()

export function organizeFindings(findings: SearchFinding[]): SearchFinding[] {
  const sorted = [...findings].sort((a, b) => order(b) - order(a) ||
    evidenceRank(b) - evidenceRank(a) || (b.score ?? -1) - (a.score ?? -1) ||
    (b.postedDate?.getTime() ?? 0) - (a.postedDate?.getTime() ?? 0) || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))

  const byUrl = new Map<string, SearchFinding>()
  const possible = new Map<string, SearchFinding[]>()
  const jobs: SearchFinding[] = []
  for (const entry of sorted) {
    const url = canonicalPostingUrl(entry.url)
    const same = url ? byUrl.get(url) : undefined
    if (same) {
      same.alternateListings.push({ id: entry.id, sourceName: entry.sourceName })
      if (entry.lastCheckedAt && (!same.lastCheckedAt || entry.lastCheckedAt > same.lastCheckedAt)) {
        same.lastCheckedAt = entry.lastCheckedAt
        same.availability = entry.availability
        same.closed = entry.closed
      }
      continue
    }
    const job = { ...entry, alternateListings: [], possibleReposts: [] } satisfies SearchFinding
    if (url) byUrl.set(url, job)
    jobs.push(job)

    if (!job.company || !job.location) continue
    const key = [job.title, job.company, withoutCountry(job.location) || job.location, ...[...job.countries].sort()].map(identity).join("|")
    const group = possible.get(key) ?? []
    group.push(job)
    possible.set(key, group)
  }

  for (const group of possible.values()) {
    if (group.length > 1) for (const job of group) {
      job.possibleReposts = group.filter((entry) => entry.id !== job.id).map((entry) => entry.id)
    }
  }
  return jobs.sort((a, b) => order(b) - order(a))
}

export async function searchResults(taskId: string): Promise<SearchResults | null> {
  const task = await db.researchTask.findUnique({ where: { id: taskId } })
  if (!task) return null
  const [jobs, profile, settings] = await Promise.all([
    db.job.findMany({ where: { id: { in: task.jobIds } }, include: { analysis: { select: { matchScore: true, scoreEvidence: true } }, jobSource: { select: { name: true, url: true } } } }),
    db.profile.findFirst({ select: { location: true } }),
    db.userSettings.findFirst({ select: { indeedDomain: true } }),
  ])
  const targetCountries = searchTargets(task.locations, profile?.location).map((target) => target.country && countryName(target.country))
  const hasCountryScope = !targetCountries.includes(null)
  const findings = jobs.map((job) => {
    const finding = toFinding(job, task.keywords)
    return {
      ...finding,
      outsideTargetCountries: hasCountryScope && finding.countryEvidence === "listed" &&
        finding.countries.every((country) => !targetCountries.includes(country)),
    }
  })
  return {
    id: task.id,
    status: task.status,
    stage: task.stage,
    createdAt: task.createdAt,
    keywords: task.keywords,
    locations: task.locations,
    sources: task.sources,
    error: task.error,
    coverage: task.coverage as unknown as SearchCoverage[],
    jobs: organizeFindings(findings),
    indeedLinks: indeedLinks(task, profile?.location, settings?.indeedDomain),
  }
}

// A cell that starts like a formula would be run by a spreadsheet.
function cell(value: string | number | null): string {
  let text = value === null ? "" : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

type CsvRow = (string | number | null)[]

function csv(rows: CsvRow[]): string {
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`
}

function searchMetadata(results?: SearchResults): CsvRow {
  return results ? [
    results.id, results.createdAt.toISOString(), results.status,
    results.keywords.join(" | "), results.locations.join(" | ") || "Anywhere",
    results.sources.map((source) => SOURCE_NAMES[source] ?? source).join(" | "),
  ] : [null, null, null, null, null, null]
}

const SEARCH_COLUMNS = ["Search ID", "Search started (UTC)", "Search status", "Search terms", "Target locations", "Requested sources"]

export function resultsCsv(jobs: SearchFinding[], results?: SearchResults, scope = "all"): string {
  const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null
  return csv([
    [
      "Title", "Hiring company", "Location as listed", "Country", "Salary stated", "Job type", "Remote", "Posted", "Last seen", "Source", "Link",
      "Text read", "Closed flag", "Mentions keywords", "Match score (AI)", "Score evidence", "Listing availability", "Last checked (UTC)",
      "Keywords in title", "Keywords in text", "Keywords across title and text", "Recorded salary min", "Recorded salary max", "Recorded currency", "Recorded pay period",
      "Salary needs review", "Countries", "Country evidence", "Outside target countries", "Same URL listing IDs", "Possible repost IDs", "Export scope", ...SEARCH_COLUMNS,
    ],
    ...jobs.map((job): CsvRow => [
      job.title, job.company, job.location, job.country, job.salary, job.jobType, REMOTE_LABELS[job.remoteEvidence], day(job.postedDate),
      day(job.lastSeenAt), job.sourceName, job.url, TEXT_EVIDENCE_LABELS[job.text], job.closed ? "Yes" : null,
      job.matchesKeywords ? "Yes" : "No", job.score, job.scoreEvidence ? SCORE_EVIDENCE_LABELS[job.scoreEvidence] : null,
      AVAILABILITY_LABELS[job.availability], job.lastCheckedAt?.toISOString() ?? null, job.titleMatches.join(" | "), job.textMatches.join(" | "), job.combinedMatches.join(" | "),
      job.salaryMin, job.salaryMax, job.salaryCurrency, job.salaryPeriod, job.salaryNeedsReview ? "Yes" : null, job.countries.join(" | "), job.countryEvidence, job.outsideTargetCountries ? "Yes" : null,
      job.alternateListings.map((entry) => entry.id).join(" | "), job.possibleReposts.join(" | "), scope, ...searchMetadata(results),
    ]),
  ])
}

export function coverageCsv(results: SearchResults): string {
  const metadata = searchMetadata(results)
  return csv([
    [...SEARCH_COLUMNS, "Place searched", "Country", "Source", "Result", "Listings found", "Details"],
    ...(results.coverage.length ? results.coverage.map((entry): CsvRow => [
      ...metadata, entry.place, entry.country ? countryName(entry.country) : null,
      SOURCE_NAMES[entry.source] ?? entry.source.replace(/^custom:/, ""), entry.status, entry.status === "ok" ? entry.found : null, entry.problem ?? entry.note ?? null,
    ]) : [[...metadata, null, null, null, "Coverage not recorded", null, results.error]]),
  ])
}
