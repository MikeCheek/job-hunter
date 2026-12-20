import { describe, expect, it, vi } from "vitest"
import type { Job } from "@prisma/client"
import { mentionsKeywords, searchTargets } from "@/lib/search-targets"
import { isClosed } from "@/lib/services/job-page"
import { adzunaCovers } from "@/lib/services/job-search/adzuna"
import { indeedDomainOf } from "@/lib/services/job-search/indeed-url"
import { LinkedInScraper } from "@/lib/services/job-search/linkedin"
import { DEFAULT_FINDING_FILTERS, filterFindings } from "@/lib/research-findings"
import { inTargetCountry } from "@/lib/services/research-task"
import { coverageCsv, indeedLinks, organizeFindings, resultsCsv, toFinding } from "@/lib/services/search-results"

const labels = (places: string[], home?: string) => searchTargets(places, home).map((t) => t.label)

describe("places to search", () => {
  it("searches a region country by country", () => {
    expect(searchTargets(["Europe"])[0]).toMatchObject({ location: "Germany", country: "de", fromRegion: true })
    expect(labels(["Europe"])).toHaveLength(31)
    expect(labels(["Europe"])).toEqual(expect.arrayContaining(["United Kingdom", "Switzerland", "Italy", "Malta"]))
    expect(labels(["Unione Europea"])).toHaveLength(27)
    expect(labels(["Unione Europea"])).not.toContain("United Kingdom")
  })
  it("mixes places without repeating them", () => {
    expect(labels(["Milan, Italy", "Germany", "DACH"])).toEqual(["Milan, Italy", "Germany", "Austria", "Switzerland"])
  })
  it("understands Remote", () => {
    expect(searchTargets(["Milan, Italy", "Remote"])[1]).toMatchObject({ location: "Italy", remoteOnly: true, country: "it" })
    expect(labels(["Europe", "Remote"])).toHaveLength(31)
    expect(searchTargets(["Remote"], "Rome, Italy")).toEqual([expect.objectContaining({ location: "Italy", remoteOnly: true })])
    expect(labels(["Austin, TX", "Europe", "Remote"])).toHaveLength(33)
    expect(searchTargets([])).toEqual([expect.objectContaining({ location: "", country: null })])
  })
  it("knows where Indeed and Adzuna are", () => {
    expect(indeedDomainOf("gb")).toBe("uk.indeed.com")
    expect(indeedDomainOf("us")).toBe("www.indeed.com")
    expect(indeedDomainOf("mt")).toBeNull()
    expect(adzunaCovers("it")).toBe(true)
    expect(adzunaCovers("pt")).toBe(false)
  })
})

describe("true results", () => {
  it("drops jobs from another country, but not ones that don't say", () => {
    expect(inTargetCountry("Porto, Portugal", { country: "de" })).toBe(false)
    expect(inTargetCountry("Berlin, Berlin, Germany", { country: "de" })).toBe(true)
    expect(inTargetCountry("Frankfurt Rhine-Main Metropolitan Area", { country: "de" })).toBe(true)
    expect(inTargetCountry("Porto, Portugal", { country: null })).toBe(true)
  })
  it("notices ads that don't speak of what was searched", () => {
    const ad = { title: "Backend Engineer", description: "We use Python, Django and C++." }
    expect(mentionsKeywords(ad, ["python developer"])).toBe(true)
    expect(mentionsKeywords(ad, ["java developer"])).toBe(false)
    expect(mentionsKeywords({ title: "JavaScript Dev", description: "" }, ["java developer"])).toBe(false)
    expect(mentionsKeywords(ad, ["C++"])).toBe(true)
    expect(mentionsKeywords(ad, ["cook", "python"])).toBe(true)
    expect(mentionsKeywords(ad, ["engineer"])).toBe(true)
  })
  it("notices closed ads", () => {
    const ld = (validThrough: string) =>
      `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Dev", validThrough })}</script>`
    expect(isClosed(`<figure class="closed-job"><figcaption>No longer accepting applications</figcaption></figure>`)).toBe(true)
    expect(isClosed(ld("2020-01-01"))).toBe(true)
    expect(isClosed(ld("2999-01-01"))).toBe(false)
    expect(isClosed("<p>Apply now</p>")).toBe(false)
  })

  const job = {
    id: "1", title: "=cmd()", company: 'Rossi, "Figli"', location: null, country: "it", source: "adzuna", sourceUrl: "https://x",
    description: "Python. ".repeat(20), originalDescription: null, textState: "snippet", salaryMin: null, salaryMax: null, jobType: null,
    remote: false, postedDate: null, lastSeenAt: null, closed: false, analysis: null,
  } as unknown as Job & { analysis: null }

  it("says what isn't known instead of guessing", () => {
    expect(toFinding(job, ["python"])).toMatchObject({
      location: null, country: "Italy", salary: null, remote: null, text: "beginning", score: null, matchesKeywords: true,
    })
  })
  it("exports a safe spreadsheet", () => {
    expect(resultsCsv([toFinding(job, ["python"])]).split("\r\n")[1]).toMatch(/^'=cmd\(\),"Rossi, ""Figli""",,Italy,,/)
  })
  it("keeps a snippet score provisional after a full ad has been fetched", () => {
    const checkedAt = new Date("2026-12-19T13:00:00Z")
    const finding = toFinding({
      ...job,
      title: "Python engineer (Remote)",
      location: "Germany; Austria",
      source: "custom",
      sourceUrl: "https://aijobs.ai/job/example",
      company: "AIJobs.ai",
      textState: null,
      remote: null,
      lastCheckedAt: checkedAt,
      salaryMin: 1560,
      salaryMax: 2040,
      currency: "PLN",
      salaryPeriod: "year",
      analysis: { matchScore: 95, scoreEvidence: "beginning" },
    }, ["python"])
    expect(finding).toMatchObject({
      company: null, sourceName: "AIJobs.ai", countries: ["Germany", "Austria"], countryEvidence: "listed",
      availability: "open", lastCheckedAt: checkedAt, scoreEvidence: "beginning", text: "full",
      remoteEvidence: "title", salary: null, salaryNeedsReview: true, salaryMin: 1560,
      titleMatches: ["python"], textMatches: ["python"],
    })
  })

  it("counts title evidence for unread listings and keeps historical availability unverified", () => {
    expect(toFinding({ ...job, title: "Python engineer", description: "", closed: false }, ["python"])).toMatchObject({
      text: "none", availability: "unverified", matchesKeywords: true, titleMatches: ["python"], textMatches: [],
    })
  })

  it("distinguishes an unstated arrangement and title-only remote from the ad itself", () => {
    const full = { ...job, textState: null, title: "Python engineer" }
    expect(toFinding(full, ["python"])).toMatchObject({ remote: null, remoteEvidence: "unknown" })
    expect(toFinding({ ...full, title: "Python engineer (Remote)", description: full.description + "No remote work." }, ["python"]))
      .toMatchObject({ remote: false, remoteEvidence: "no" })
    expect(toFinding({ ...full, textState: "snippet", description: full.description + "Fully remote." }, ["python"]))
      .toMatchObject({ remote: null, remoteEvidence: "beginning" })
  })

  it("merges tracking variants, groups reposts, and keeps distinct cities and job keys", () => {
    const first = toFinding({
      ...job, title: "Python engineer", location: "Milan, Italy", sourceUrl: "https://example.com/job?id=1&utm_source=board",
      textState: null, analysis: { matchScore: 75, scoreEvidence: "full" },
    }, ["python"])
    const match = organizeFindings([
      { ...first, id: "same", sourceName: "Another board", url: "https://example.com/job?id=1", score: 95, scoreEvidence: "beginning" },
      { ...first, id: "repost", url: "https://example.com/job?id=2" },
      { ...first, id: "rome", location: "Rome, Italy", url: "https://example.com/job?id=3" },
      first,
    ])
    expect(match).toHaveLength(3)
    expect(match.find((entry) => entry.id === first.id)).toMatchObject({
      alternateListings: [{ id: "same", sourceName: "Another board" }], possibleReposts: ["repost"],
    })
    expect(match.find((entry) => entry.id === "rome")?.possibleReposts).toEqual([])
  })

  it("uses the same country, text and freshness filters and exports coverage", () => {
    const fresh = toFinding({
      ...job, title: "Python engineer", location: "Berlin, Germany", postedDate: new Date("2026-12-18T00:00:00Z"),
    }, ["python"])
    const older = { ...fresh, id: "old", postedDate: new Date("2026-11-01T00:00:00Z") }
    const abroad = { ...fresh, id: "abroad", countries: ["Austria"] }
    const jobs = [fresh, older, abroad]
    const results = {
      id: "search1", status: "completed", createdAt: new Date("2026-12-19T00:00:00Z"), stage: null, error: null,
      keywords: ["python"], locations: ["DACH"], sources: ["adzuna"], jobs,
      coverage: [{ place: "Germany", country: "de", source: "adzuna", status: "failed" as const, found: 0, problem: "Blocked" }],
      indeedLinks: [],
    }
    const scoped = filterFindings(jobs, { ...DEFAULT_FINDING_FILTERS, country: "Germany", text: "beginning", days: "7" }, results.createdAt)
    expect(scoped.map((entry) => entry.id)).toEqual([fresh.id])
    expect(resultsCsv(scoped, results, "Filtered").trim().split("\r\n")).toHaveLength(2)
    expect(resultsCsv(scoped, results, "Filtered")).toContain("Filtered,search1,2026-12-19T00:00:00.000Z,completed,python,DACH,Adzuna")
    expect(coverageCsv(results)).toContain("Germany,Germany,Adzuna,failed,,Blocked")
  })

  it("links each country's Indeed", () => {
    const task = { keywords: ["python"], locations: ["Milan, Italy", "United Kingdom", "Malta"], jobType: null, remote: null }
    expect(indeedLinks(task, null, "www.indeed.com").map((link) => link.url)).toEqual([
      "https://it.indeed.com/jobs?q=python&l=Milan%2C%20Italy",
      "https://uk.indeed.com/jobs?q=python",
    ])
  })
})

it("tells no results on LinkedIn from a blocked search", async () => {
  const scraper = new LinkedInScraper()
  const get = vi.spyOn(scraper as unknown as { get: () => Promise<unknown> }, "get")
  get.mockResolvedValueOnce({ status: 200, data: "<!DOCTYPE html>\n\n<!---->  " })
  expect(await scraper.search({ keywords: "a" })).toEqual([])
  get.mockResolvedValueOnce({ status: 200, data: "<html><script>challenge()</script></html>" })
  await expect(scraper.search({ keywords: "a" })).rejects.toThrow("may be blocking")
})

it("reads several pages of LinkedIn and keeps what it has if one fails", async () => {
  vi.useFakeTimers()
  const scraper = new LinkedInScraper()
  const ten = Array.from({ length: 10 }, (_, i) => ({ id: String(i) }))
  const page = vi
    .spyOn(scraper as unknown as { searchPage: () => Promise<unknown[]> }, "searchPage")
    .mockResolvedValueOnce(ten)
    .mockRejectedValueOnce(new Error("x"))
  const result = scraper.search({ keywords: "a", pages: 3 })
  await vi.runAllTimersAsync()
  expect(await result).toHaveLength(10)
  expect(page).toHaveBeenCalledTimes(2)
  vi.useRealTimers()
})
