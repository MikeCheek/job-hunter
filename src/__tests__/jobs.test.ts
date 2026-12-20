import { describe, expect, it } from "vitest"
import { checkedSalary, coercedAmount } from "@/lib/ai/schemas/salary-fields"
import { contextSize } from "@/lib/ai/providers/ollama"
import { annualSalary, formatSalary, parseAmount, parseSalary } from "@/lib/salary"
import { detectJobType, detectRemote, detectSeniority, tryLocalExtraction } from "@/lib/services/job-local-extraction"
import { dedupePostings, legacyPostingId, postingId } from "@/lib/services/job-search/job-id"
import { alertText, isDue } from "@/lib/services/search-alerts"
import { mailConfig } from "@/lib/services/notify"

describe("parseAmount", () => {
  it.each([
    ["50.000", 50000],
    ["50,000", 50000],
    ["50 000", 50000],
    ["1.250.000", 1250000],
    ["50.000,00", 50000],
    ["2.500", 2500],
    ["30.50", 30.5],
    ["30,5", 30.5],
    ["55k", 55000],
    ["52.5k", 52500],
    ["€ 45.000", 45000],
    ["", null],
    ["abc", null],
  ])("%s → %s", (input, expected) => {
    expect(parseAmount(input)).toBe(expected)
  })
})

describe("parseSalary", () => {
  const s = (min: number | null, max: number | null, currency: string, period: string) => ({ min, max, currency, period })
  it.each([
    ["Pay: €30 - €40 per hour", s(30, 40, "EUR", "hour")],
    ["RAL 50.000 € - 60.000 €", s(50000, 60000, "EUR", "year")],
    ["€2.500 per month", s(2500, 2500, "EUR", "month")],
    ["$80,000 - $100,000 a year", s(80000, 100000, "USD", "year")],
    ["Salary $80k-$100k", s(80000, 100000, "USD", "year")],
    ["€50-60k", s(50000, 60000, "EUR", "year")],
    ["Compensation: €50.000 - €60.000", s(50000, 60000, "EUR", "year")],
    ["RAL 35.000 - 45.000", s(35000, 45000, "EUR", "year")],
    ["Salary: CHF 90'000 – 110'000", s(90000, 110000, "CHF", "year")],
    ["45.000 EUR to 55.000 EUR gross", s(45000, 55000, "EUR", "year")],
    ["£500 per day", s(500, 500, "GBP", "day")],
    ["Up to $120,000 per year", s(null, 120000, "USD", "year")],
    ["Salary from €40.000", s(40000, null, "EUR", "year")],
    ["Stipendio: 1.800 € al mese", s(1800, 1800, "EUR", "month")],
  ])("%s", (text, expected) => {
    expect(parseSalary(text)).toEqual(expected)
  })

  it.each([
    "We raised $20 million last year",
    "We manage a budget of €500.000 - €900.000",
    "Serving 10.000 - 50.000 customers",
    "A referral bonus of €1.000",
    "Founded in 2010 - 2012",
    "Discounts of €10 - €20",
  ])("finds no salary in: %s", (text) => {
    expect(parseSalary(text)).toBeNull()
  })
})

describe("salary extracted by the AI", () => {
  const extracted = { salaryMin: 50000, salaryMax: 60000, currency: "€", salaryPeriod: "year" }

  it("reads European thousands", () => {
    expect(coercedAmount.parse("50.000")).toBe(50000)
    expect(coercedAmount.parse("€50k")).toBe(50000)
    expect(coercedAmount.parse(null)).toBeNull()
  })

  it("keeps the currency and the period", () => {
    expect(checkedSalary(extracted, "We offer 50.000 - 60.000 €")).toEqual({
      salaryMin: 50000,
      salaryMax: 60000,
      currency: "EUR",
      salaryPeriod: "year",
    })
  })

  it("trusts the page over the model's misreadings", () => {
    const misread = (salaryMin: number, salaryMax: number, salaryPeriod: string) => ({ salaryMin, salaryMax, currency: "EUR", salaryPeriod })
    expect(checkedSalary(misread(3000, 4000, "month"), "Pay is €30 - €40 per hour.")).toMatchObject({
      salaryMin: 30,
      salaryPeriod: "hour",
    })
    expect(checkedSalary(misread(50000, 60000, "month"), "Salary 50.000-60.000 €. Hybrid in Milan.").salaryPeriod).toBe("year")
    // A wording the parser doesn't know.
    expect(checkedSalary(misread(48000, 52000, "month"), "tra i 48mila (48.000) e i 52.000")).toMatchObject({
      salaryMin: 48000,
      salaryPeriod: "year",
    })
  })

  it("drops a salary the page doesn't state", () => {
    expect(checkedSalary(extracted, "Competitive salary")).toEqual({})
  })
})

describe("salary display", () => {
  it("shows the right currency and period, also with one limit", () => {
    expect(formatSalary({ salaryMin: 50000, salaryMax: 60000, currency: "EUR" })).toBe("€50,000 – €60,000 / year")
    expect(formatSalary({ salaryMin: 30, salaryMax: 30, currency: "EUR", salaryPeriod: "hour" })).toBe("€30 / hour")
    expect(formatSalary({ salaryMin: null, salaryMax: 90000, currency: "GBP" })).toBe("Up to £90,000 / year")
    expect(formatSalary({ salaryMin: 50000, currency: null })).toBe("From 50,000 / year")
    expect(formatSalary({})).toBeNull()
  })

  it("compares pay for different periods", () => {
    expect(annualSalary({ salaryMin: 3000, salaryMax: 3000, salaryPeriod: "month" })).toBe(36000)
  })
})

describe("remote, seniority and job type", () => {
  it.each([
    ["This is not a remote job", false],
    ["Remote work is not possible", false],
    ["This position isn't remote", false],
    ["No remote", false],
    ["Hybrid role, 2 days remote per week", false],
    ["Experience with remote sensing and remote servers", false],
    ["This is a fully remote position", true],
    ["You can work remotely from anywhere in Europe", true],
    ["Location: Remote", true],
    ["Lavoro da remoto", true],
    ["We are an office in Milan", false],
  ])("remote: %s → %s", (text, expected) => {
    expect(detectRemote(text)).toBe(expected)
  })

  it("uses the title and the location", () => {
    expect(detectRemote("A great team", "Data Engineer (Remote)")).toBe(true)
    expect(detectRemote("A great team", "Data Engineer", "Remote, Italy")).toBe(true)
  })

  it.each([
    ["You will report to a senior manager", "Backend Developer", undefined],
    ["You will report to a senior manager", "Junior Developer", "Entry level"],
    ["Join our team", "Senior Developer", "Senior"],
    ["We are looking for a senior engineer to join us", "", "Senior"],
    ["Seniority level: Associate\nEmployment type: Full-time", "Engineer", "Associate"],
    ["Work with senior and junior colleagues", "Developer", undefined],
  ])("seniority: %s (%s) → %s", (text, title, expected) => {
    expect(detectSeniority(text, title)).toBe(expected)
  })

  it("doesn't take contract negotiation for a contract job", () => {
    expect(detectJobType("You will handle contract negotiation")).toBeUndefined()
    expect(detectJobType("6-month contract")).toBe("contract")
    expect(detectJobType("This is a full time role")).toBe("full-time")
  })

  it("extracts all of it from a LinkedIn page", () => {
    const html = `<h1 class="top-card-layout__title">Backend Developer</h1>
      <div class="show-more-less-html__markup">${"We build payment systems for shops. ".repeat(10)}
      You report to a senior manager. This is not a remote job. Salary: 50.000 € - 60.000 €.</div>
      <li class="description__job-criteria-item"><h3 class="description__job-criteria-subheader">Employment type</h3>
      <span class="description__job-criteria-text">Full-time</span></li>`
    const result = tryLocalExtraction(html, "https://www.linkedin.com/jobs/view/1", "")
    expect(result).toMatchObject({
      salaryMin: 50000,
      salaryMax: 60000,
      currency: "EUR",
      salaryPeriod: "year",
      jobType: "full-time",
      remote: false,
    })
    expect(result.seniorityLevel).toBeUndefined()
  })
})

describe("posting ids", () => {
  const job = { title: "Developer", company: "Acme" }

  it("uses the board's own id", () => {
    expect(postingId("linkedin", { ...job, url: "https://it.linkedin.com/jobs/view/developer-at-acme-4012345678" })).toBe(
      "linkedin-4012345678"
    )
    expect(postingId("indeed", { ...job, url: "https://it.indeed.com/rc/clk?jk=ab12cd34&fccid=1" })).toBe("indeed-ab12cd34")
  })

  it("tells the same role in two cities apart", () => {
    const rome = postingId("linkedin", { ...job, location: "Rome" })
    expect(rome).not.toBe(postingId("linkedin", { ...job, location: "Milan" }))
    expect(rome).toBe(postingId("linkedin", { ...job, location: "Rome " }))
  })

  it("still recognizes jobs saved by earlier versions", () => {
    expect(legacyPostingId("linkedin", "Developer", "Acme")).toMatch(/^linkedin-[0-9a-z]+$/)
  })

  it("drops repeats and cross-posts, and keeps separate postings", () => {
    const post = (id: string, source: string, location: string) => ({ ...job, id, source, location })
    const kept = dedupePostings([
      post("linkedin-1", "linkedin", "Rome, Italy"),
      post("linkedin-1", "linkedin", "Rome, Italy"),
      post("linkedin-2", "linkedin", "Milan, Italy"),
      post("linkedin-3", "linkedin", "Rome, Italy"),
      post("indeed-1", "indeed", "Rome"),
    ])
    expect(kept.map((j) => j.id)).toEqual(["linkedin-1", "linkedin-2", "linkedin-3"])
  })
})

describe("Ollama context", () => {
  it("makes room for the prompt and the answer", () => {
    expect(contextSize(3000, 8192)).toBe(8192)
    expect(contextSize(30_000, 8192)).toBe(16384)
    expect(contextSize(80_000, 8192)).toBe(32768)
  })

  it("refuses a prompt Ollama would cut without saying so", () => {
    expect(() => contextSize(200_000, 8192)).toThrow(/too long/)
  })
})

describe("job alerts", () => {
  const now = Date.parse("2026-01-10T12:00:00Z")
  const hoursAgo = (h: number) => new Date(now - h * 3600_000)

  it("runs daily or weekly", () => {
    expect(isDue(null, "daily", now)).toBe(true)
    expect(isDue(hoursAgo(12), "daily", now)).toBe(false)
    expect(isDue(hoursAgo(24), "daily", now)).toBe(true)
    expect(isDue(hoursAgo(48), "weekly", now)).toBe(false)
    expect(isDue(hoursAgo(24 * 7), "weekly", now)).toBe(true)
  })

  it("lists the jobs, and keeps line breaks out of the subject", () => {
    const { subject, text } = alertText("Dev\r\nBcc: x@y.z", [
      {
        title: "Developer",
        company: "Acme",
        location: "Rome",
        sourceUrl: "https://example.com/1",
        salaryMin: 40000,
        salaryMax: 50000,
        currency: "EUR",
        salaryPeriod: "year",
        analysis: { matchScore: 81.6 },
      },
    ])
    expect(subject).toBe('1 new job for "Dev Bcc: x@y.z"')
    expect(text).toContain("Rome · €40,000 – €50,000 / year · 82% match")
    expect(text).toContain("https://example.com/1")
  })

  it("only uses email when a server is set", () => {
    expect(mailConfig({ NODE_ENV: "test" })).toBeNull()
    expect(mailConfig({ NODE_ENV: "test", SMTP_HOST: "mail.example.com", SMTP_PORT: "465" })?.transport).toMatchObject({
      port: 465,
      secure: true,
    })
  })
})
