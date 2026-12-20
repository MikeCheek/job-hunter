import { normalizeJobType, type JobTypeBucket } from "./normalize"

const INDEED_JOB_TYPE: Record<JobTypeBucket, string> = {
  "full-time": "fulltime",
  "part-time": "parttime",
  contract: "contract",
  temporary: "temporary",
  internship: "internship",
}

export const INDEED_DOMAIN_RE = /^(www|[a-z]{2})\.indeed\.com$/

export interface IndeedQuery {
  keywords: string
  location?: string
  page?: number
  jobType?: string | null
  remote?: boolean | null
  indeedDomain?: string | null
}

// Countries whose Indeed address isn't their two-letter code, and the others
// that have one.
const INDEED_SPECIAL: Record<string, string> = { us: "www", gb: "uk" }
const INDEED_COUNTRIES = new Set(
  "de fr it es nl pl be ch at ie pt se dk no fi cz ro hu gr lu ca au in br mx nz sg za jp".split(" ")
)

// Null where there is no Indeed.
export function indeedDomainOf(country: string): string | null {
  if (INDEED_SPECIAL[country]) return `${INDEED_SPECIAL[country]}.indeed.com`
  return INDEED_COUNTRIES.has(country) ? `${country}.indeed.com` : null
}

export function indeedOrigin(domain?: string | null): string {
  return `https://${domain && INDEED_DOMAIN_RE.test(domain) ? domain : "www.indeed.com"}`
}

// Also used by the Jobs page, to open a search on Indeed itself.
export function indeedSearchUrl(query: IndeedQuery): string {
  const parts = [`q=${encodeURIComponent(query.keywords)}`]
  if (query.location) parts.push(`l=${encodeURIComponent(query.location)}`)
  const jobType = normalizeJobType(query.jobType)
  if (jobType) parts.push(`jt=${INDEED_JOB_TYPE[jobType]}`)
  // Indeed's "Remote" attribute filter.
  if (query.remote) parts.push(`sc=${encodeURIComponent("0kf:attr(DSQF7);")}`)
  if (query.page) parts.push(`start=${(query.page - 1) * 10}`)
  return `${indeedOrigin(query.indeedDomain)}/jobs?${parts.join("&")}`
}
