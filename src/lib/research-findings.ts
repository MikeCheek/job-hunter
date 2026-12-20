export const TEXT_EVIDENCE_LABELS = {
  full: "Full ad",
  beginning: "Snippet",
  raw: "Page text",
  none: "Not read",
} as const

export const SCORE_EVIDENCE_LABELS = {
  full: "Based on full ad",
  beginning: "Based on snippet",
  raw: "Based on page text",
  unknown: "Score basis not recorded",
} as const

export const AVAILABILITY_LABELS = { open: "Open when checked", closed: "Closed", unverified: "Unverified" } as const
export const REMOTE_LABELS = { ad: "Remote in ad", beginning: "Remote in snippet", title: "Remote in title or location", unknown: "Not stated", no: "On-site or hybrid in ad" } as const

export const DEFAULT_FINDING_FILTERS = {
  country: "",
  text: "",
  availability: "",
  remote: "",
  days: "",
  includeOther: false,
  onlyTargetCountries: false,
}

export const UNKNOWN_COUNTRY = "unknown"

export function readFindingFilters(params: URLSearchParams) {
  return {
    country: params.get("country") ?? "",
    text: params.get("text") ?? "",
    availability: params.get("availability") ?? "",
    remote: params.get("remote") ?? "",
    days: params.get("days") ?? "",
    includeOther: params.get("includeOther") === "1",
    onlyTargetCountries: params.get("onlyTargetCountries") === "1",
  }
}

export function findingFilterParams(filters: typeof DEFAULT_FINDING_FILTERS): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value === true ? "1" : value)
  return params
}

type FilterableFinding = {
  countries: string[]
  outsideTargetCountries: boolean
  text: keyof typeof TEXT_EVIDENCE_LABELS
  availability: keyof typeof AVAILABILITY_LABELS
  remoteEvidence: keyof typeof REMOTE_LABELS
  matchesKeywords: boolean
  postedDate: Date | string | null
}

export function filterFindings<T extends FilterableFinding>(jobs: readonly T[], filters: typeof DEFAULT_FINDING_FILTERS, now = new Date()): T[] {
  const days = Number(filters.days)
  const cutoff = [7, 30, 90].includes(days) ? new Date(now.toISOString().slice(0, 10)).getTime() - days * 86_400_000 : null
  return jobs.filter((job) => {
    if (filters.onlyTargetCountries && job.outsideTargetCountries) return false
    if (!filters.includeOther && (!job.matchesKeywords || (job.availability === "closed" && filters.availability !== "closed"))) return false
    if (filters.country === UNKNOWN_COUNTRY ? job.countries.length > 0 : filters.country && !job.countries.includes(filters.country)) return false
    if (filters.text && job.text !== filters.text) return false
    if (filters.availability && job.availability !== filters.availability) return false
    if (filters.remote === "any" && job.remoteEvidence !== "ad" && job.remoteEvidence !== "title" && job.remoteEvidence !== "beginning") return false
    if (filters.remote && filters.remote !== "any" && job.remoteEvidence !== filters.remote) return false
    return cutoff === null || (job.postedDate !== null && new Date(job.postedDate).getTime() >= cutoff)
  })
}
