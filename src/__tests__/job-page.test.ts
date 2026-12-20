import { afterEach, describe, expect, it, vi } from "vitest"
import { AxiosError, type AxiosResponse } from "axios"
import { fetchJobPage, RateLimitedError, readJobPage } from "@/lib/services/job-page"
import { seniorityLabel } from "@/lib/services/job-search/normalize"
import { parseSalary } from "@/lib/salary"
import { tryLocalExtraction } from "@/lib/services/job-local-extraction"
import { cleanedText, readAd, translateAd } from "@/lib/services/job-enrichment"
import { extractedJobSchema } from "@/lib/ai/schemas/extracted-job"

const safeGet = vi.hoisted(() => vi.fn())
vi.mock("@/lib/net/safe-fetch", () => ({ safeGet }))
afterEach(() => safeGet.mockReset())

const url = "https://it.linkedin.com/jobs/view/software-engineer-123"
const others = `<section class="similar-jobs"><ul><li>Software Developer 3Brain Genova 33.000,00 € - 48.000,00 €</li></ul></section>`
const page = (ad: string) => `<body><nav>Sign in</nav><section class="top-card-layout"><h1 class="top-card-layout__title">Software Engineer</h1><span class="topcard__flavor--bullet">Genova</span></section>
  <div class="show-more-less-html__markup"><p>${ad}</p><ul><li>Python</li><li>SQL</li></ul></div>${others}</body>`
const ad = "Cerchiamo uno sviluppatore per il nostro team di Genova, che lavori su sistemi di pagamento con Python e SQL. ".repeat(4)

describe("reading a job page", () => {
  it("leaves out other companies' jobs and their salaries", () => {
    const { text, description } = readJobPage(page(ad), url)
    expect(text).toContain("Software Engineer\nGenova")
    expect(text).not.toContain("3Brain")
    expect(description).toMatch(/Python\nSQL$/)
    expect(parseSalary(text)).toBeNull()
    expect(tryLocalExtraction(page(ad), url, text).salaryMin).toBeUndefined()
  })

  it("leaves them out on unknown sites too", () => {
    const { text } = readJobPage(`<body><main>Developer in Rome</main>${others}<aside>Other</aside></body>`, "https://example.com/job")
    expect(text).toBe("Developer in Rome")
  })

  it("keeps the ad's own salary and original text", async () => {
    safeGet.mockResolvedValue({ data: page(`${ad} RAL di base non inferiore a 37.000 €, in linea con il CCNL.`) })
    const result = await readAd(url, "")
    expect(result).toMatchObject({ closed: false, checkedAt: expect.any(Date), textState: "original", originalLanguage: "Italian", salaryMin: 37000, salaryMax: undefined, currency: "EUR", salaryPeriod: "year" })
    expect(result.description).toContain("Cerchiamo uno sviluppatore")
  })

  it("marks the text of an unknown page for cleaning up", async () => {
    safeGet.mockResolvedValue({ data: `<body><main>${"A developer job with lots of text. ".repeat(20)}</main></body>` })
    const result = await readAd("https://example.com/job", "")
    expect(result).toMatchObject({ textState: "raw", enriched: true })
    expect(result.checkedAt).toBeUndefined()
  })
  it("records a closed listing even if the body of the ad cannot be read", async () => {
    const gone = new AxiosError("gone", undefined, undefined, undefined, { status: 410 } as AxiosResponse)
    safeGet.mockRejectedValue(gone)
    expect(await readAd(url, "")).toMatchObject({ closed: true, enriched: false, checkedAt: expect.any(Date) })
  })

})

describe("finishing a job's text", () => {
  const job = { description: ad, salaryMin: 37000, salaryMax: null, jobType: null, seniorityLevel: null, remote: null, requirements: [], responsibilities: [] }
  const answer = (fields: object) => extractedJobSchema.parse({ title: "Developer", company: "Acme", ...fields })
  const english = "We are looking for a developer for our team in Genoa, to work on payment systems with Python and SQL. ".repeat(4)
  const ai = (...answers: string[]) => ({ generateText: vi.fn(async () => answers.shift() ?? "") })

  it("keeps the facts already found", () => {
    const result = cleanedText(job, answer({ description: english, salaryMin: 33000, seniorityLevel: "medium", requirements: ["Python"] }))
    expect(result).toMatchObject({ description: english.trim(), textState: null, originalLanguage: null, seniorityLevel: null, requirements: ["Python"] })
    expect(result).not.toHaveProperty("salaryMin")
  })
  it("notices an ad the model only claims to have translated", () => {
    expect(cleanedText(job, answer({ description: ad, originalLanguage: "Italian" }))).toMatchObject({ textState: "original", originalLanguage: "Italian" })
  })
  it("fails rather than losing the text", () => {
    expect(() => cleanedText(job, answer({ description: "" }))).toThrow()
  })
  it("asks again for a translation that is shortened or missing", async () => {
    const model = ai(ad, `<ad>\n${english}\n</ad>`)
    expect(await translateAd(ad, model)).toBe(english.trim())
    expect(model.generateText).toHaveBeenCalledTimes(2)
    await expect(translateAd(ad, ai("We want a developer.", ad))).rejects.toThrow(/didn't translate/)
  })
})

it("reads a range written with a slash", () => {
  expect(parseSalary("RETRIBUZIONE: 30.000/40.000 € annui")).toMatchObject({ min: 30000, max: 40000, currency: "EUR", period: "year" })
  expect(parseSalary("Retribuzione RAL 30000/35000")).toMatchObject({ min: 30000, max: 35000 })
  expect(parseSalary("€30/hour")).toMatchObject({ min: 30, period: "hour" })
})

describe("a site that limits requests", () => {
  const limited = (status: number) => new AxiosError("limited", undefined, undefined, undefined, { status } as AxiosResponse)

  it("is asked again after a pause", async () => {
    safeGet.mockRejectedValueOnce(limited(429)).mockResolvedValue({ data: "ok" })
    expect(await fetchJobPage(url, [0, 0])).toBe("ok")
  })
  it("is reported when it keeps refusing", async () => {
    safeGet.mockRejectedValue(limited(999))
    await expect(fetchJobPage(url, [0, 0])).rejects.toThrow(RateLimitedError)
    expect(safeGet).toHaveBeenCalledTimes(3)
  })
  it("isn't asked again after other errors", async () => {
    safeGet.mockRejectedValue(limited(404))
    await expect(fetchJobPage(url, [0, 0])).rejects.toThrow("limited")
    expect(safeGet).toHaveBeenCalledTimes(1)
  })
})

it("keeps only known seniority levels", () => {
  expect(["mid-senior level", "Senior", "medium", "empty", "Livello medio", "Junior"].map(seniorityLabel)).toEqual(["Mid-Senior level", "Mid-Senior level", undefined, undefined, undefined, "Entry level"])
})
