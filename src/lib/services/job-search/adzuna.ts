import axios from "axios"
import { countryCode, withoutCountry } from "@/lib/locations"
import { normalizeJobType, type JobTypeBucket } from "./normalize"
import { postingId } from "./job-id"
import { SourceUnavailableError } from "./unavailable"
import type { JobSearchParams, JobSearchResult } from "./index"

// Adzuna collects ads from many sites and has an official search API
// (https://developer.adzuna.com). It returns the first 500 characters of an ad.

const API = "https://api.adzuna.com/v1/api/jobs"

const CURRENCIES: Record<string, string> = {
  gb: "GBP", us: "USD", at: "EUR", au: "AUD", be: "EUR", br: "BRL", ca: "CAD", ch: "CHF", de: "EUR", es: "EUR",
  fr: "EUR", in: "INR", it: "EUR", mx: "MXN", nl: "EUR", nz: "NZD", pl: "PLN", sg: "SGD", za: "ZAR",
}

const JOB_TYPE_PARAM: Partial<Record<JobTypeBucket, string>> = {
  "full-time": "full_time",
  "part-time": "part_time",
  contract: "contract",
  temporary: "contract",
}

export interface AdzunaKeys {
  appId: string
  appKey: string
}

interface AdzunaJob {
  id: string | number
  title: string
  description?: string
  created?: string
  redirect_url?: string
  company?: { display_name?: string }
  location?: { display_name?: string }
  salary_min?: number
  salary_max?: number
  salary_is_predicted?: string | number
  contract_time?: string
  contract_type?: string
}

export const adzunaCovers = (country: string) => country in CURRENCIES

// The country in the place; without one, the Indeed country from Settings.
export function adzunaCountry(location: string | undefined, indeedDomain: string | null | undefined): string {
  const fromIndeed = (indeedDomain ?? "").split(".")[0]
  return countryCode(location) ?? (fromIndeed === "www" || !fromIndeed ? "us" : fromIndeed === "uk" ? "gb" : fromIndeed)
}

export function adzunaQuery(params: JobSearchParams) {
  const jobType = normalizeJobType(params.jobType)
  const typeParam = jobType && JOB_TYPE_PARAM[jobType]
  const where = withoutCountry(params.location)
  return {
    what: jobType === "internship" ? `${params.keywords} internship` : params.keywords,
    ...(where && { where, distance: 25 }),
    // There is no filter for remote jobs, only words to look for.
    ...(params.remote && { what_or: "remote remoto" }),
    ...(typeParam && { [typeParam]: 1 }),
    results_per_page: (params.pages ?? 1) > 1 ? 50 : 25,
  }
}

const clean = (text: string | undefined) => (text ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim()

export function adzunaResult(job: AdzunaJob, country: string): JobSearchResult {
  // Adzuna's own estimates are not something the employer offers.
  const stated = String(job.salary_is_predicted ?? "0") !== "1" && Boolean(job.salary_min || job.salary_max)
  const title = clean(job.title)
  const company = clean(job.company?.display_name) || "Unknown company"
  const location = clean(job.location?.display_name)
  return {
    id: postingId("adzuna", { title, company, location, boardId: String(job.id) }),
    title,
    company,
    location,
    description: clean(job.description),
    url: job.redirect_url ?? "",
    source: "adzuna",
    postedAt: job.created,
    isSnippet: true,
    jobType: job.contract_type === "contract" ? "contract" : normalizeJobType(job.contract_time) ?? undefined,
    ...(stated && {
      salaryMin: job.salary_min ? Math.round(job.salary_min) : null,
      salaryMax: job.salary_max ? Math.round(job.salary_max) : null,
      currency: CURRENCIES[country],
      salaryPeriod: "year",
    }),
  }
}

export async function searchAdzuna(params: JobSearchParams, keys: AdzunaKeys | null | undefined): Promise<JobSearchResult[]> {
  if (!keys) throw new SourceUnavailableError("Adzuna needs a free API key: add it in Settings → Integrations.")
  const country = adzunaCountry(params.location, params.indeedDomain)
  if (!CURRENCIES[country]) throw new Error(`Adzuna has no jobs for ${params.location || "this country"}.`)

  // Errors are described by status only: the address contains the key.
  const { status, data } = await axios
    .get(`${API}/${country}/search/${params.page || 1}`, {
      params: { app_id: keys.appId, app_key: keys.appKey, ...adzunaQuery(params) },
      headers: { Accept: "application/json" },
      timeout: 20000,
      validateStatus: () => true,
    })
    .catch(() => {
      throw new Error("Adzuna couldn't be reached.")
    })
  if (status === 401 || status === 403) throw new SourceUnavailableError("Adzuna refused the API key: check it in Settings → Integrations.")
  if (status === 429) throw new SourceUnavailableError("Adzuna's limit for your API key is reached. Try again later.", true)
  if (status >= 400 || !Array.isArray(data?.results)) throw new Error(`Adzuna couldn't answer this search (status ${status}).`)
  return (data.results as AdzunaJob[]).filter((job) => job.id && job.title).map((job) => adzunaResult(job, country))
}
