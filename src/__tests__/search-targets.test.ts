import { describe, expect, it, vi } from "vitest"
import type { Job } from "@prisma/client"
import { mentionsKeywords, searchTargets } from "@/lib/search-targets"
import { isClosed } from "@/lib/services/job-page"
import { adzunaCovers } from "@/lib/services/job-search/adzuna"
import { indeedDomainOf } from "@/lib/services/job-search/indeed-url"
import { LinkedInScraper } from "@/lib/services/job-search/linkedin"
import { inTargetCountry } from "@/lib/services/research-task"
import { indeedLinks, resultsCsv, toFinding } from "@/lib/services/search-results"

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
