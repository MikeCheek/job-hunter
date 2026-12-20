import { describe, expect, it } from "vitest"
import { AiJsonExtractionError, extractJsonFromAiResponse } from "@/lib/ai/json-extraction"
import { formatProfileForPrompt } from "@/lib/ai/prompts/profile-context"
import { makeId } from "@/lib/services/ats-detection"
import { normalizeJobType, normalizeSeniority } from "@/lib/services/job-search"
import { INDEED_DOMAIN_RE } from "@/lib/services/job-search/indeed"
import { nextApplicationStatus, statusImpliedByStep } from "@/lib/services/application-status"
import { withAiLimits } from "@/lib/ai/limiter"
import type { FullProfile } from "@/types"

describe("extractJsonFromAiResponse", () => {
  it("unwraps a fenced code block", () => {
    expect(extractJsonFromAiResponse('Here you go:\n```json\n{"a":1}\n```')).toBe('{"a":1}')
  })

  it("skips safety-classifier preamble lines", () => {
    const text = 'User Safety: safe\nBot Safety: safe\n{"ok":true}'
    expect(JSON.parse(extractJsonFromAiResponse(text))).toEqual({ ok: true })
  })

  it("finds an object embedded in prose", () => {
    expect(JSON.parse(extractJsonFromAiResponse('Sure! {"x": [1, 2]} hope that helps'))).toEqual({ x: [1, 2] })
  })

  it("throws a descriptive error when there is no JSON", () => {
    expect(() => extractJsonFromAiResponse("I cannot help with that")).toThrow(AiJsonExtractionError)
  })
})

describe("ATS job ids", () => {
  it("gives different postings on the same board different ids", () => {
    const a = makeId("https://boards.greenhouse.io/acme/jobs/111")
    const b = makeId("https://boards.greenhouse.io/acme/jobs/222")
    const c = makeId("https://boards.greenhouse.io/other/jobs/111")
    expect(new Set([a, b, c]).size).toBe(3)
  })

  it("is stable for the same posting", () => {
    expect(makeId("https://jobs.lever.co/acme/x")).toBe(makeId("https://jobs.lever.co/acme/x"))
  })
})

describe("search filter normalization", () => {
  it.each([
    ["Mid-Senior level", "mid-senior"],
    ["senior", "mid-senior"],
    ["Entry level", "entry"],
    ["junior developer", "entry"],
    ["Associate", "associate"],
    ["Director", "director"],
    ["Executive", "executive"],
    ["Internship", "internship"],
    ["", null],
  ])("seniority %s → %s", (input, expected) => {
    expect(normalizeSeniority(input)).toBe(expected)
  })

  it.each([
    ["full-time", "full-time"],
    ["Full time", "full-time"],
    ["part_time", "part-time"],
    ["Contract", "contract"],
    ["Freelance", "contract"],
    ["internship", "internship"],
    ["whatever", null],
  ])("job type %s → %s", (input, expected) => {
    expect(normalizeJobType(input)).toBe(expected)
  })

  it("only accepts real Indeed country domains", () => {
    expect(INDEED_DOMAIN_RE.test("it.indeed.com")).toBe(true)
    expect(INDEED_DOMAIN_RE.test("www.indeed.com")).toBe(true)
    expect(INDEED_DOMAIN_RE.test("evil.com")).toBe(false)
    expect(INDEED_DOMAIN_RE.test("it.indeed.com.evil.com")).toBe(false)
  })
})

describe("application status ↔ pipeline steps", () => {
  it("maps step names and progress to statuses", () => {
    expect(statusImpliedByStep("Technical interview", "COMPLETED", false)).toBe("INTERVIEW_COMPLETED")
    expect(statusImpliedByStep("HR call", "PENDING", true)).toBe("INTERVIEW_SCHEDULED")
    expect(statusImpliedByStep("Take-home assignment", "IN_PROGRESS", false)).toBe("TECHNICAL_ASSESSMENT")
    expect(statusImpliedByStep("Offer", "COMPLETED", false)).toBe("OFFER_RECEIVED")
    expect(statusImpliedByStep("Anything", "FAILED", false)).toBe("REJECTED")
    expect(statusImpliedByStep("Anything", "PENDING", false)).toBeNull()
  })

  it("only moves the status forward and never touches final states", () => {
    expect(nextApplicationStatus("APPLIED", "INTERVIEW_SCHEDULED")).toBe("INTERVIEW_SCHEDULED")
    expect(nextApplicationStatus("OFFER_RECEIVED", "INTERVIEW_COMPLETED")).toBeNull()
    expect(nextApplicationStatus("INTERVIEW_COMPLETED", "REJECTED")).toBe("REJECTED")
    expect(nextApplicationStatus("ACCEPTED", "REJECTED")).toBeNull()
    expect(nextApplicationStatus("WITHDRAWN", "OFFER_RECEIVED")).toBeNull()
    expect(nextApplicationStatus("APPLIED", null)).toBeNull()
  })
})

describe("formatProfileForPrompt", () => {
  const now = new Date("2024-03-01")
  const profile: FullProfile = {
    id: "1",
    name: "Mario",
    email: null,
    phone: null,
    location: "Turin",
    linkedInUrl: null,
    portfolioUrl: null,
    githubUsername: null,
    kaggleUsername: null,
    summary: null,
    profilePictureUrl: null,
    createdAt: now,
    updatedAt: now,
    skills: [{ id: "s", name: "Python", category: null, proficiency: null, profileId: "1" }],
    experiences: [
      {
        id: "e",
        company: "Reply",
        position: "AI Engineer",
        location: null,
        startDate: now,
        endDate: null,
        current: true,
        description: "Embedded AI",
        achievements: [],
        profileId: "1",
      },
    ],
    education: [],
    projects: [
      {
        id: "p",
        name: "EdgeCraft",
        description: "TinyML studio",
        url: null,
        repoUrl: null,
        readme: "README ".repeat(10_000),
        technologies: ["React"],
        highlights: [],
        source: null,
        groupName: null,
        profileId: "1",
      },
    ],
    certifications: [],
  }

  it("includes skills and experience by name, not as [object Object]", () => {
    const text = formatProfileForPrompt(profile)
    expect(text).toContain("Skills: Python")
    expect(text).toContain("AI Engineer at Reply (2024-03 – present)")
    expect(text).not.toContain("[object Object]")
  })

  it("leaves out READMEs and internal ids", () => {
    const text = formatProfileForPrompt(profile)
    expect(text).not.toContain("README")
    expect(text).not.toContain("profileId")
    expect(text.length).toBeLessThan(1000)
  })
})

describe("AI concurrency limits", () => {
  it("never runs more than one Ollama request at a time", async () => {
    let active = 0
    let maxActive = 0
    const task = () =>
      withAiLimits("ollama", false, async () => {
        active++
        maxActive = Math.max(maxActive, active)
        await new Promise((resolve) => setTimeout(resolve, 10))
        active--
      })
    await Promise.all([task(), task(), task(), task()])
    expect(maxActive).toBe(1)
  })

  it("allows two concurrent OpenRouter requests", async () => {
    let active = 0
    let maxActive = 0
    const task = () =>
      withAiLimits("openrouter", false, async () => {
        active++
        maxActive = Math.max(maxActive, active)
        await new Promise((resolve) => setTimeout(resolve, 10))
        active--
      })
    await Promise.all([task(), task(), task(), task()])
    expect(maxActive).toBe(2)
  })
})
