import { existsSync } from "fs"
import type { Server } from "http"
import puppeteer, { type Browser, type Page } from "puppeteer-core"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"
import { ITALIAN_AD, startFakeAi, startJobSite } from "./fake-sites"

// Opens the app in a real browser. Needs the app running on a database that
// holds only the mock data (npm run db:seed): the tests change it.
//   APP_URL     where the app is (default http://localhost:3000)
//   E2E_AI_URL   where the app finds the tests' stand-in for the AI, e.g.
//                http://host.docker.internal:3599/v1 when the app runs in Docker
//   CHROME_PATH  if Chrome isn't in a usual place

const BASE = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")
const AI_PORT = 3599
const SITE_PORT = 3598
const AI_URL = process.env.E2E_AI_URL || `http://127.0.0.1:${AI_PORT}/v1`
const CHROME = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find((path): path is string => Boolean(path) && existsSync(path!))

let browser: Browser
let ai: { server: Server; asked: string[] }
let site: Server

const api = async (path: string, method = "GET", body?: unknown) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  })
  return { status: res.status, data: await res.json().catch(() => null) }
}

// A page that notes everything that goes wrong on it.
async function open(path: string): Promise<{ page: Page; problems: string[] }> {
  const page = await browser.newPage()
  const problems: string[] = []
  page.on("pageerror", (err) => problems.push(`error: ${err instanceof Error ? err.message : err}`))
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console: ${msg.text()}`)
  })
  page.on("response", (res) => {
    if (res.url().startsWith(BASE) && res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url()}`)
  })
  await page.goto(path.startsWith("http") ? path : `${BASE}${path}`, { waitUntil: "networkidle2" })
  return { page, problems }
}

const waitForText = (page: Page, text: string) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 30_000 }, text).catch(async () => {
    throw new Error(`"${text}" didn't appear. The page says:\n${(await page.evaluate(() => document.body.innerText)).slice(0, 1500)}`)
  })

async function clickButton(page: Page, text: string) {
  const clicked = await page.evaluate((t) => {
    const button = [...document.querySelectorAll("button, a")].find((b) => b.textContent?.trim() === t) as HTMLElement | undefined
    button?.click()
    return Boolean(button)
  }, text)
  expect(clicked, `a "${text}" button`).toBe(true)
}

beforeAll(async () => {
  expect(CHROME, "Chrome wasn't found: set CHROME_PATH").toBeTruthy()
  const profile = await api("/api/profile")
  if (profile.data?.email !== "jamie.rivera@example.com") {
    throw new Error("These tests change and clear data, so they only run on a database with nothing but the mock data.")
  }
  ai = await startFakeAi(AI_PORT)
  site = await startJobSite(SITE_PORT)
  await api("/api/settings", "PUT", { defaultAiProvider: "local-ai-lab", localAiBaseUrl: AI_URL })
  browser = await puppeteer.launch({ executablePath: CHROME, args: ["--no-sandbox"] })
})

// A failed test must not leave its tabs to the next one.
afterEach(async () => {
  const [, ...tabs] = (await browser?.pages()) ?? []
  await Promise.all(tabs.map((tab) => tab.close().catch(() => {})))
})

afterAll(async () => {
  await browser?.close()
  ai?.server.close()
  site?.close()
})

describe("every page opens without errors", () => {
  it.each([
    "/", "/profile", "/jobs", "/job-sources", "/jobs/compare", "/searches", "/save", "/applications", "/pipelines", "/companies", "/cv", "/cover-letter", "/settings",
  ])("%s", async (path) => {
    const { page, problems } = await open(path)
    expect(problems).toEqual([])
    expect((await page.evaluate(() => document.querySelector("main")?.innerText ?? "")).length).toBeGreaterThan(20)
    await page.close()
  })

  it.each([
    "/", "/profile", "/jobs", "/job-sources", "/jobs/compare", "/searches", "/save", "/applications", "/pipelines", "/companies", "/cv", "/cover-letter", "/settings",
  ])("%s fits a phone", async (path) => {
    const page = await browser.newPage()
    await page.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true })
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle2" })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    // Nothing is cut off at the side, unless it's in something that scrolls.
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll("main button, main a, main input, main h1")]
        .filter((el) => {
          const box = el.getBoundingClientRect()
          // Dropdowns keep an invisible input of one pixel.
          if (box.width <= 1 || (box.left >= 0 && box.right <= 361)) return false
          for (let up = el.parentElement; up && up.tagName !== "MAIN"; up = up.parentElement) {
            if (/auto|scroll/.test(getComputedStyle(up).overflowX)) return false
          }
          return true
        })
        .map((el) => el.textContent)
    )
    expect(cut).toEqual([])
    await page.close()
  })

  it("a job's page", async () => {
    const jobs = (await api("/api/jobs")).data
    const job = (jobs.jobs ?? jobs)[0]
    const { page, problems } = await open(`/jobs/${job.id}`)
    await waitForText(page, job.title)
    expect(problems).toEqual([])
    await page.close()
  })
})

describe("the Save button", () => {
  // What the bookmark does when it's pressed on a page. Returns the tab it opens.
  async function press(address: string, change = (code: string) => code): Promise<Page> {
    const { page: install } = await open("/save")
    const code = await install.$eval("a[draggable]", (a) => a.getAttribute("href")!)
    await install.close()
    const { page } = await open(address)
    const opened = browser.waitForTarget((t) => t.url().startsWith(`${BASE}/save`), { timeout: 15_000 })
    await page.evaluate(change(decodeURIComponent(code.replace(/^javascript:/, ""))))
    const tab = await (await opened).page()
    await page.close()
    return tab!
  }

  it("saves and scores an ad, and translates it when it's opened", async () => {
    const before = ai.asked.length
    const tab = await press(`http://127.0.0.1:${SITE_PORT}/ad`)
    await waitForText(tab, "Job saved")
    await waitForText(tab, "73% match")
    // The page was read without AI: the only question was the score.
    expect(ai.asked.length - before).toBe(1)
    expect(ai.asked.join()).not.toContain("private")
    expect(tab.url()).toBe(`${BASE}/save`)

    await clickButton(tab, "Open the job")
    await waitForText(tab, "TRANSLATED: we are looking for")
    await waitForText(tab, "Originally posted in Italian")
    const id = tab.url().split("/").pop()
    await tab.close()
    expect((await api(`/api/jobs/${id}`)).data).toMatchObject({
      title: "Sviluppatore Python", company: "Rossi", location: "Milano, IT", salaryMin: 40000, salaryMax: 50000, currency: "EUR",
      textState: null, originalDescription: ITALIAN_AD, analysis: { matchScore: 73 },
    })
  })

  it("doesn't save the same ad twice", async () => {
    const tab = await press(`http://127.0.0.1:${SITE_PORT}/ad`)
    await waitForText(tab, "You already had this job")
    await tab.close()
  })

  it("saves ads on very long pages", async () => {
    const tab = await press(`http://127.0.0.1:${SITE_PORT}/long`)
    await waitForText(tab, "Cuoco at Rossi")
    await tab.close()
  })

  it("asks first when the page wasn't sent by the person's own button", async () => {
    const tab = await press(`http://127.0.0.1:${SITE_PORT}/plain`, (code) => code.replace(/"[0-9a-f]{32}"/, '"other"'))
    await waitForText(tab, "Save this page as a job?")
    await tab.close()
  })

  it("refuses requests from other websites", async () => {
    const res = await fetch(`${BASE}/api/jobs/save-page`, { method: "POST", headers: { Origin: "https://example.com" }, body: "{}" })
    expect(res.status).toBe(403)
  })
})

it("searches several places and says what it found and where it couldn't look", async () => {
  const { page, problems } = await open("/jobs")
  await clickButton(page, "Manual")
  await clickButton(page, "+ DACH")
  await page.type('input[aria-label="Places"]', "Malta")
  await page.keyboard.press("Enter")
  await waitForText(page, "places, searched one by one")

  // The ad saved above and one without a score become jobs from My Job Sources, which need no other
  // website to be searched.
  const backup = (await api("/api/settings/backup")).data
  const jobs: Array<{ title: string; company: string; source: string }> = backup.tables.job
  for (const job of jobs) if (job.title === "Sviluppatore Python" || job.company === "Willow Creative Studio") job.source = "custom"
  expect((await api("/api/settings/backup", "POST", backup)).status).toBe(200)
  const { data } = await api("/api/jobs/search", "POST", {
    keywords: ["python", "frontend"], locations: ["DACH", "Malta"], sources: ["adzuna", "custom"], autoFetchDetails: false, autoAnalyze: true, thorough: true,
  })
  await expect.poll(async () => (await api(`/api/research-tasks/${data.taskId}`)).data.status, { timeout: 20_000 }).toBe("completed")

  const { page: report, problems: reportProblems } = await open(`/searches/${data.taskId}`)
  await waitForText(report, "Sviluppatore Python")
  await waitForText(report, "Not searched: Adzuna needs a free API key")
  const links = await report.$$eval('a[href*="indeed.com"]', (all) => all.map((a) => a.getAttribute("href")))
  expect(links).toEqual(["de", "at", "ch"].flatMap((c) => ["python", "frontend"].map((q) => `https://${c}.indeed.com/jobs?q=${q}`)))
  const found = (await api(`/api/research-tasks/${data.taskId}/results`)).data.jobs
  expect(found.map((job: { score: number }) => job.score)).toEqual([73, 73])
  await report.setViewport({ width: 400, height: 800 })
  expect(await report.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(400)
  const csv = await (await fetch(`${BASE}/api/research-tasks/${data.taskId}/results?format=csv`)).text()
  expect(csv).toContain("Sviluppatore Python,Rossi")
  expect([...problems, ...reportProblems]).toEqual([])
  expect((await fetch(`${BASE}/api/research-tasks/nothing/results`)).status).toBe(404)
})

it("can be installed, and says what to check when the computer can't be reached", async () => {
  const { page } = await open("/")
  const client = await page.createCDPSession()
  const { installabilityErrors } = await client.send("Page.getInstallabilityErrors")
  // Test browsers have no profile to install into.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([])
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null))
  await page.reload({ waitUntil: "networkidle2" })
  // The worker has its own connection.
  const worker = await (await browser.waitForTarget((t) => t.type() === "service_worker")).createCDPSession()
  const connect = (offline: boolean) =>
    worker.send("Network.emulateNetworkConditions", { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  await worker.send("Network.enable")
  await connect(true)
  await page.goto(`${BASE}/jobs`).catch(() => {})
  await waitForText(page, "JobFinder can't be reached")
  await connect(false)
  await clickButton(page, "Try again")
  await waitForText(page, "Add Manually")
})

it("on a phone, the menu closes after a choice and jobs can be filtered", async () => {
  const page = await browser.newPage()
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true })
  await page.goto(`${BASE}/jobs`, { waitUntil: "networkidle2" })
  await page.locator('button[data-slot="sheet-trigger"]').click()
  await waitForText(page, "Date Posted")
  await page.evaluate(() => ([...document.querySelectorAll("button")].find((b) => /^Show \d+ jobs?$/.test(b.textContent ?? "")) as HTMLElement).click())
  await page.waitForFunction(() => !document.body.innerText.includes("Date Posted"))
  await clickButton(page, "More")
  await waitForText(page, "Cover Letter")
  await clickButton(page, "Companies")
  await waitForText(page, "Add Company")
  await page.waitForFunction(() => !document.querySelector('[data-slot="sheet-content"]'))
})

it("searching Adzuna without a key says what to do", async () => {
  const { page } = await open("/jobs")
  await clickButton(page, "Manual")
  const { data } = await api("/api/jobs/search", "POST", { keywords: ["python"], locations: ["Milan, Italy"], sources: ["adzuna"], autoFetchDetails: true, autoAnalyze: true })
  await expect
    .poll(async () => (await api(`/api/research-tasks/${data.taskId}`)).data, { timeout: 20_000 })
    .toMatchObject({ status: "failed", error: expect.stringContaining("Adzuna needs a free API key") })
  await page.close()
})

it("a backup brings everything back", async () => {
  const backup = (await api("/api/settings/backup")).data
  expect(backup.tables.job.length).toBeGreaterThan(1)
  expect((await api("/api/settings/clear", "DELETE")).status).toBe(200)
  expect((await api("/api/settings/backup")).data.tables.profile).toEqual([])

  const { page } = await open("/settings")
  const input = await page.waitForSelector("input[type=file]")
  const { writeFileSync, rmSync, mkdtempSync } = await import("fs")
  const folder = mkdtempSync(`${(await import("os")).tmpdir()}/jf-backup-`)
  writeFileSync(`${folder}/backup.json`, JSON.stringify(backup))
  await input!.uploadFile(`${folder}/backup.json`)
  await waitForText(page, "Everything in the app now is replaced")
  await clickButton(page, "Yes, replace everything")
  await waitForText(page, "Backup restored")
  rmSync(folder, { recursive: true })
  await page.close()

  const after = (await api("/api/settings/backup")).data
  expect(after.tables).toEqual(backup.tables)
  expect(after.files).toEqual(backup.files)

  // A damaged one changes nothing.
  const broken = { ...backup, tables: { ...backup.tables, job: [{ nonsense: true }] } }
  expect((await api("/api/settings/backup", "POST", broken)).status).toBe(400)
  expect((await api("/api/settings/backup")).data.tables).toEqual(backup.tables)
})
