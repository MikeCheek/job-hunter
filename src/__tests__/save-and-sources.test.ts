import { afterEach, describe, expect, it, vi } from "vitest"
import axios from "axios"
import { Prisma } from "@prisma/client"
import { countryCode, withoutCountry } from "@/lib/locations"
import { readPayload, saveButtonCode } from "@/lib/save-button"
import { BACKED_UP, checkBackup, NOT_BACKED_UP } from "@/lib/services/backup"
import { needsReminder, reminderText } from "@/lib/services/follow-ups"
import { readJobPage } from "@/lib/services/job-page"
import { adzunaCountry, adzunaQuery, adzunaResult, searchAdzuna } from "@/lib/services/job-search/adzuna"
import { postingId } from "@/lib/services/job-search/job-id"
import { adAddress } from "@/lib/services/save-page"
import { adzunaKeys, toPublicSettings } from "@/lib/services/settings"
import { structuredPosting } from "@/lib/services/structured-posting"

const ld = (data: object) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`
const posting = {
  "@type": "JobPosting",
  title: "Backend Developer",
  description: "&lt;p&gt;We build payment systems.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Python&lt;/li&gt;&lt;li&gt;SQL&lt;/li&gt;&lt;/ul&gt;" + "More about the role. ".repeat(20),
  hiringOrganization: { "@type": "Organization", name: "Acme &amp; Co" },
  jobLocation: { address: { addressLocality: "Milano", addressCountry: "IT" } },
  employmentType: ["FULL_TIME"],
  baseSalary: { currency: "EUR", value: { minValue: 40000, maxValue: "50000", unitText: "YEAR" } },
  datePosted: "2026-12-01",
}

describe("ads described for search engines", () => {
  it("are read without the page around them", () => {
    const html = `<body>${ld({ "@graph": [{ "@type": "WebSite" }, posting] })}<nav>Menu</nav>Backend Developer Apply now</body>`
    expect(structuredPosting(html)).toMatchObject({
      title: "Backend Developer", company: "Acme & Co", location: "Milano, IT", jobType: "full-time",
      salary: { min: 40000, max: 50000, currency: "EUR", period: "year" },
    })
    const page = readJobPage(html, "https://acme.example/jobs/1")
    expect(page.description).toMatch(/^We build payment systems\.\nPython\nSQL\s+More/)
    expect(page.text).not.toContain("Menu")
  })
  it("are ignored when there are several, or the page shows another job", () => {
    expect(structuredPosting(`<body>${ld([posting, { ...posting, title: "Cook" }])}</body>`)).toBeNull()
    expect(structuredPosting(`<body>${ld(posting)}<h1>Data Analyst</h1>${"Text of the other ad. ".repeat(40)}</body>`)).toBeNull()
    expect(structuredPosting(`<body><script type="application/ld+json">{broken</script></body>`)).toBeNull()
  })
})

describe("the Save button", () => {
  it("gives each ad one address", () => {
    expect(adAddress("https://www.linkedin.com/jobs/search/?currentJobId=4012345678&keywords=x")).toEqual({ source: "linkedin", url: "https://www.linkedin.com/jobs/view/4012345678" })
    expect(adAddress("https://it.indeed.com/jobs?q=python&l=Milano&vjk=ab12cd34")).toEqual({ source: "indeed", url: "https://it.indeed.com/viewjob?jk=ab12cd34" })
    expect(adAddress("https://jobs.example.com/ad?id=7&utm_source=x#apply")).toEqual({ source: "manual", url: "https://jobs.example.com/ad?id=7" })
    expect(adAddress("https://notlinkedin.com/jobs/view/4012345678").source).toBe("manual")
  })
  it("recognizes an Adzuna ad that a search already found", () => {
    const url = "https://www.adzuna.it/details/129698749?utm_medium=api"
    expect(postingId(adAddress(url).source, { title: "a", company: "b", url })).toBe("adzuna-129698749")
  })
  it("carries the app's address and key, and reads what it sent", () => {
    const code = decodeURIComponent(saveButtonCode("http://localhost:3000", "k1"))
    expect(code).toMatch(/^javascript:\(/)
    expect(code).toContain('"http://localhost:3000","k1"')
    const sent = { url: "https://example.com", html: "<body>100% è #1</body>", pageTitle: "t", selection: "", key: "k1" }
    expect(readPayload(`#${encodeURIComponent(JSON.stringify(sent))}`)).toEqual(sent)
    expect(readPayload("#%7Bbroken")).toBeNull()
    expect(readPayload("")).toBeNull()
  })
})

describe("Adzuna", () => {
  afterEach(() => vi.restoreAllMocks())
  const keys = { appId: "id", appKey: "very-secret" }
  const answer = (status: number, data: unknown) => vi.spyOn(axios, "get").mockResolvedValue({ status, data })

  it("searches the right country", () => {
    expect(adzunaCountry("Milan, Italy", "www.indeed.com")).toBe("it")
    expect(adzunaCountry("Monaco, Germania", null)).toBe("de")
    expect(adzunaCountry("Milano", "it.indeed.com")).toBe("it")
    expect(adzunaCountry("London", "uk.indeed.com")).toBe("gb")
    expect(adzunaCountry(undefined, null)).toBe("us")
    expect(countryCode("Remote")).toBeNull()
    expect(withoutCountry("Milan, Italy")).toBe("Milan")
    expect(withoutCountry("Italy")).toBe("")
  })
  it("translates the search", () => {
    expect(adzunaQuery({ keywords: "python", location: "Milan, Italy", jobType: "Full time", remote: true })).toMatchObject({ what: "python", where: "Milan", full_time: 1, what_or: "remote remoto" })
    expect(adzunaQuery({ keywords: "python", location: "Italy" })).toEqual({ what: "python", results_per_page: 25 })
  })
  it("doesn't pass its own salary estimates off as the employer's", () => {
    const job = { id: 5, title: "<strong>Python</strong> Developer", company: { display_name: "Acme" }, salary_min: 30000, salary_max: 40000.4, salary_is_predicted: "1" }
    expect(adzunaResult(job, "it")).not.toHaveProperty("salaryMin")
    expect(adzunaResult({ ...job, salary_is_predicted: "0" }, "it")).toMatchObject({ id: "adzuna-5", title: "Python Developer", salaryMin: 30000, salaryMax: 40000, currency: "EUR", isSnippet: true })
  })
  it("says what is wrong, without the key", async () => {
    await expect(searchAdzuna({ keywords: "x" }, null)).rejects.toThrow(/Settings/)
    answer(401, {})
    await expect(searchAdzuna({ keywords: "x" }, keys)).rejects.toThrow(/refused the API key/)
    answer(429, {})
    await expect(searchAdzuna({ keywords: "x" }, keys)).rejects.toThrow(/limit/)
    await expect(searchAdzuna({ keywords: "x", location: "Dublin, Ireland" }, keys)).rejects.toThrow(/no jobs for Dublin/)
    vi.spyOn(axios, "get").mockRejectedValue(new Error("GET ...app_key=very-secret"))
    await expect(searchAdzuna({ keywords: "x" }, keys)).rejects.toThrow(/^Adzuna couldn't be reached\.$/)
  })
  it("returns the jobs", async () => {
    const get = answer(200, { results: [{ id: "1", title: "Dev" }, { title: "no id" }] })
    expect(await searchAdzuna({ keywords: "x", location: "Roma, Italia" }, keys)).toHaveLength(1)
    expect(get.mock.calls[0][0]).toBe("https://api.adzuna.com/v1/api/jobs/it/search/1")
  })
  it("takes its keys from the settings, then the environment, and never shows them", () => {
    const env = { NODE_ENV: "test", ADZUNA_APP_ID: "e", ADZUNA_APP_KEY: "f" } as const
    expect(adzunaKeys(null, env)).toEqual({ appId: "e", appKey: "f" })
    expect(adzunaKeys(null, { NODE_ENV: "test" })).toBeNull()
    const shown = toPublicSettings({ adzunaAppKey: "very-secret" } as never)
    expect(JSON.stringify(shown)).not.toContain("very-secret")
    expect(shown.adzunaAppKeySet).toBe(true)
  })
})

describe("follow-up reminders", () => {
  const day = new Date("2026-12-20T00:00:00Z")
  const at = (time: string) => Date.parse(time)
  const application = { followUpDate: day, followUpRemindedAt: null, status: "APPLIED" as const }

  it("come once, on the morning of the day", () => {
    expect(needsReminder(application, at("2026-12-19T23:00:00Z"))).toBe(false)
    expect(needsReminder(application, at("2026-12-20T01:00:00Z"))).toBe(false)
    expect(needsReminder(application, at("2026-12-20T08:00:00Z"))).toBe(true)
    expect(needsReminder({ ...application, followUpRemindedAt: new Date("2026-12-20T08:00:00Z") }, at("2026-12-20T09:00:00Z"))).toBe(false)
  })
  it("come again for a new date, and not for closed applications", () => {
    expect(needsReminder({ ...application, followUpRemindedAt: new Date("2026-12-10T08:00:00Z") }, at("2026-12-20T08:00:00Z"))).toBe(true)
    expect(needsReminder({ ...application, status: "REJECTED" }, at("2026-12-20T08:00:00Z"))).toBe(false)
  })
  it("say which application", () => {
    const item = { followUpDate: day, appliedDate: new Date("2026-12-10T00:00:00Z"), job: { title: "Dev\nBcc: x", company: "Acme", sourceUrl: null } }
    expect(reminderText([item], at("2026-12-20T08:00:00Z"))).toEqual({ subject: "Follow up today: Dev Bcc: x at Acme", text: "Dev Bcc: x at Acme\napplied 10 December" })
    expect(reminderText([item, item], at("2026-12-22T08:00:00Z"))).toMatchObject({ subject: "2 applications to follow up today", text: expect.stringContaining("due 20 December") })
  })
})

describe("backup", () => {
  it("covers every table", () => {
    const models = Prisma.dmmf.datamodel.models.map((m) => m.name[0].toLowerCase() + m.name.slice(1))
    expect([...BACKED_UP, ...NOT_BACKED_UP].sort()).toEqual(models.sort())
  })
  it("creates rows after the ones they refer to", () => {
    const order = BACKED_UP.map((name) => name[0].toUpperCase() + name.slice(1))
    for (const model of Prisma.dmmf.datamodel.models) {
      if (!order.includes(model.name)) continue
      for (const field of model.fields) {
        if (field.relationFromFields?.length) expect(order.indexOf(field.type), `${model.name}.${field.name}`).toBeLessThan(order.indexOf(model.name))
      }
    }
  })
  const valid = { format: "jobfinder-backup", version: 1, tables: Object.fromEntries(BACKED_UP.map((n) => [n, []])), files: { pdfs: {}, uploads: {} } }
  it("refuses files that aren't a whole backup", () => {
    expect(checkBackup(valid)).toBe(valid)
    expect(() => checkBackup({ profile: {} })).toThrow(/isn't a JobFinder backup/)
    expect(() => checkBackup({ ...valid, version: 2 })).toThrow(/newer version/)
    expect(() => checkBackup({ ...valid, tables: { ...valid.tables, job: undefined } })).toThrow(/damaged/)
    expect(() => checkBackup({ ...valid, files: { pdfs: { "../../.env": "eA==" }, uploads: {} } })).toThrow(/unexpected file/)
  })
})
