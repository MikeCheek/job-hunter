import type { Job, JobAnalysis, ResearchTask } from "@prisma/client"
import { db } from "@/lib/db"
import { countryName } from "@/lib/locations"
import { formatSalary } from "@/lib/salary"
import { mentionsKeywords, searchTargets } from "@/lib/search-targets"
import { isDescriptionThin } from "@/lib/services/job-enrichment"
import { indeedDomainOf, indeedSearchUrl } from "@/lib/services/job-search/indeed-url"
import type { SearchCoverage } from "@/lib/services/research-task"

// What a search found, with only what the ads and the boards say. Anything
// that isn't stated is null, never a guess; the score is the AI's opinion.

export interface SearchFinding {
  id: string
  title: string
  company: string
  location: string | null
  country: string | null
  source: string
  url: string | null
  salary: string | null
  jobType: string | null
  remote: boolean | null
  postedDate: Date | null
  lastSeenAt: Date | null
  // "full": all of the ad was read. "beginning": only the start is available.
  text: "full" | "beginning" | "none"
  closed: boolean
  // False: the board returned it, but the ad doesn't speak of what was searched.
  matchesKeywords: boolean
  score: number | null
}

export interface SearchResults {
  id: string
  status: string
  stage: string | null
  createdAt: Date
  keywords: string[]
  locations: string[]
  error: string | null
  coverage: SearchCoverage[]
  jobs: SearchFinding[]
  indeedLinks: Array<{ label: string; url: string }>
}

export function toFinding(job: Job & { analysis: Pick<JobAnalysis, "matchScore"> | null }, keywords: string[]): SearchFinding {
  const text = isDescriptionThin(job.description) ? "none" : job.textState === "snippet" ? "beginning" : "full"
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location || null,
    country: job.country ? countryName(job.country) : null,
    source: job.source,
    url: job.sourceUrl || null,
    salary: formatSalary(job),
    jobType: job.jobType,
    remote: text === "full" ? job.remote : null,
    postedDate: job.postedDate,
    lastSeenAt: job.lastSeenAt,
    text,
    closed: job.closed,
    // The original too: a translation may word things differently.
    matchesKeywords: mentionsKeywords({ title: job.title, description: `${job.description} ${job.originalDescription ?? ""}` }, keywords),
    score: job.analysis ? Math.round(job.analysis.matchScore) : null,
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

const order = (job: SearchFinding) => Number(!job.closed) * 2 + Number(job.matchesKeywords)

export async function searchResults(taskId: string): Promise<SearchResults | null> {
  const task = await db.researchTask.findUnique({ where: { id: taskId } })
  if (!task) return null
  const [jobs, profile, settings] = await Promise.all([
    db.job.findMany({ where: { id: { in: task.jobIds } }, include: { analysis: { select: { matchScore: true } } } }),
    db.profile.findFirst({ select: { location: true } }),
    db.userSettings.findFirst({ select: { indeedDomain: true } }),
  ])
  return {
    id: task.id,
    status: task.status,
    stage: task.stage,
    createdAt: task.createdAt,
    keywords: task.keywords,
    locations: task.locations,
    error: task.error,
    coverage: task.coverage as unknown as SearchCoverage[],
    jobs: jobs
      .map((job) => toFinding(job, task.keywords))
      .sort((a, b) => order(b) - order(a) || (b.score ?? -1) - (a.score ?? -1) || a.title.localeCompare(b.title)),
    indeedLinks: indeedLinks(task, profile?.location, settings?.indeedDomain),
  }
}

// A cell that starts like a formula would be run by a spreadsheet.
function cell(value: string | number | null): string {
  let text = value === null ? "" : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

const TEXT_LABELS = { full: "Full ad", beginning: "Beginning only", none: "Not read" }

export function resultsCsv(jobs: SearchFinding[]): string {
  const day = (date: Date | null) => (date ? date.toISOString().slice(0, 10) : null)
  const yesNo = (value: boolean | null) => (value === null ? null : value ? "Yes" : "No")
  const rows: Array<Array<string | number | null>> = [
    [
      "Title", "Company", "Location", "Country", "Salary stated", "Job type", "Remote", "Posted", "Last listed", "Source", "Link",
      "Text read", "Closed", "Mentions keywords", "Match score (AI)",
    ],
    ...jobs.map((job) => [
      job.title, job.company, job.location, job.country, job.salary, job.jobType, yesNo(job.remote), day(job.postedDate), day(job.lastSeenAt),
      job.source, job.url, TEXT_LABELS[job.text], yesNo(job.closed), yesNo(job.matchesKeywords), job.score,
    ]),
  ]
  // The mark at the start makes Excel read accents correctly.
  return `\uFEFF${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`
}
