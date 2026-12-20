import { describe, expect, it, vi } from "vitest"
import { Facts } from "@/lib/ai/grounding"
import { extractedProfileSchema } from "@/lib/ai/schemas/extracted-profile"
import { escapeLatex, toPlainText, toTextList } from "@/lib/services/latex/ai-content"
import { CvBuilder, maxProjects } from "@/lib/services/latex/builder"
import { withoutGreeting } from "@/lib/services/latex/check-prose"
import { readPageCount } from "@/lib/services/latex/compiler"
import { tighten, wantsOnePage } from "@/lib/services/latex/page-fit"
import { TemplateService } from "@/lib/services/latex/templates"
import { verifyImportedProfile } from "@/lib/services/verify-import"
import type { FullProfile } from "@/types"

const date = (d: string) => new Date(`${d}T00:00:00Z`)

const profile = {
  id: "p",
  name: "Mario Rossi",
  email: "mario@example.com",
  phone: "+39 347 1234567",
  location: "Turin",
  linkedInUrl: "https://www.linkedin.com/in/mario-rossi/",
  githubUsername: "mario_r",
  portfolioUrl: null,
  kaggleUsername: null,
  summary: "Backend developer.",
  profilePictureUrl: null,
  createdAt: date("2024-01-01"),
  updatedAt: date("2024-01-01"),
  skills: ["Python", "PostgreSQL", "JavaScript"].map((name) => ({ id: name, name, category: null, proficiency: null, profileId: "p" })),
  experiences: [
    {
      id: "a",
      company: "OldCo",
      position: "Junior Developer",
      location: null,
      startDate: date("2018-01-01"),
      endDate: date("2019-12-01"),
      current: false,
      description: "Maintained internal tools.",
      achievements: [],
      profileId: "p",
    },
    {
      id: "b",
      company: "PayCo",
      position: "Backend Developer",
      location: "Turin",
      startDate: date("2020-01-01"),
      endDate: null,
      current: true,
      description: "Payment APIs in Python.",
      achievements: ["Cut response time by 40%"],
      profileId: "p",
    },
  ],
  projects: ["ShopBot", "Maps", "Notes", "Games"].map((name) => ({
    id: name,
    name,
    description: `${name} is a Python app.`,
    url: null,
    repoUrl: null,
    readme: null,
    technologies: ["Python"],
    highlights: [],
    source: null,
    groupName: null,
    profileId: "p",
  })),
  education: [],
  certifications: [],
} satisfies FullProfile

const job = {
  title: "Platform Engineer",
  company: "Kappa",
  location: "Milan",
  description: "We run Kubernetes and Terraform with 200 people. 5 years of experience required.",
  requirements: ["Kubernetes"],
}

const template = new TemplateService().getDefaultCvTemplates().find((t) => t.id === "classic")!.latexCode
const letter = new TemplateService().getDefaultCoverLetterTemplates()[1].latexCode

// A compiler that reports the given page counts, one per call.
const pages = (...counts: Array<number | null>) => {
  let call = 0
  return { compile: vi.fn(async () => ({ pdf: Buffer.from("%PDF"), pageCount: counts[Math.min(call++, counts.length - 1)] })) }
}
const answers = (...replies: unknown[]) => {
  let call = 0
  return { generate: vi.fn(async () => JSON.stringify(replies[Math.min(call++, replies.length - 1)])) }
}

describe("CV generation", () => {
  const honest = {
    summary: "Backend developer who cut response time by 40% at PayCo.",
    experience: [
      { id: "E1", bullets: ["Built payment APIs in Python, cutting response time by 40%"] },
      { id: "E2", bullets: [] },
    ],
    projects: [{ id: "P2", description: "A Python app for maps." }],
    skills: ["PostgreSQL", "Kubernetes"],
  }

  it("takes facts from the profile and prose from the AI", async () => {
    const ai = answers(honest)
    const { latex, usedAi, warnings } = await new CvBuilder(pages(1)).buildCv(job, profile, template, ai)
    expect(usedAi).toBe(true)
    expect(warnings).toEqual([])
    expect(ai.generate).toHaveBeenCalledTimes(1)
    expect(latex).toContain("cutting response time by 40\\%")
    expect(latex).toContain("\\href{https://www.linkedin.com/in/mario-rossi/}{linkedin.com/in/mario-rossi}")
    expect(latex).toContain("\\href{https://github.com/mario_r}{github.com/mario\\_r}")
    // Every job is there once, newest first, even one with no bullets.
    expect(latex.match(/Backend Developer/g)).toHaveLength(1)
    expect(latex.indexOf("PayCo} ") < latex.indexOf("OldCo")).toBe(true)
    expect(latex).toContain("Jan 2018 – Dec 2019")
    // A skill the candidate doesn't have can't be added.
    expect(latex).toContain("PostgreSQL, Python, JavaScript")
    expect(latex).not.toContain("Kubernetes")
    expect(latex).not.toMatch(/CANDIDATE_|%%SECTION|N\/A/)
  })

  it("sends the achievements to the AI", async () => {
    const generate = vi.fn(async (prompt: string) => (prompt ? JSON.stringify(honest) : ""))
    await new CvBuilder(pages(1)).buildCv(job, profile, template, { generate })
    expect(generate.mock.calls[0][0]).toContain("Cut response time by 40%")
  })

  it("asks again about invented claims, then leaves them out and says so", async () => {
    const invented = {
      ...honest,
      summary: "Backend developer with Kubernetes experience. Works with Python.",
      experience: [{ id: "E1", bullets: ["Cut response time by 30%", "Deployed on AWS", "Built payment APIs in Python"] }],
      projects: [
        { id: "P9", description: "Payment API Benchmark" },
        { id: "P1", description: "Used by 5000 customers." },
      ],
    }
    const ai = { generate: vi.fn(async (prompt: string) => (prompt ? JSON.stringify(invented) : "")) }
    const { latex, warnings } = await new CvBuilder(pages(1)).buildCv(job, profile, template, ai)
    expect(ai.generate).toHaveBeenCalledTimes(2)
    expect(ai.generate.mock.calls[1][0]).toContain("Cut response time by 30%")
    expect(latex).not.toMatch(/30\\%|AWS|Kubernetes|Benchmark|5000/)
    expect(latex).toContain("Works with Python.")
    expect(latex).toContain("Built payment APIs in Python")
    expect(latex).toContain("ShopBot is a Python app.")
    expect(warnings[0]).toContain("4 statements your profile doesn't support")
  })

  it("cuts padding and drops vague claims the entry doesn't make", async () => {
    const vague = {
      ...honest,
      experience: [
        { id: "E1", bullets: ["Built payment APIs in Python, ensuring scalability and high availability"] },
        { id: "E2", bullets: ["Maintained internal tools", "Supported the transition to modern infrastructure practices"] },
      ],
    }
    const { latex } = await new CvBuilder(pages(1)).buildCv(job, profile, template, answers(vague))
    expect(latex).toContain("\\item Built payment APIs in Python\n")
    expect(latex).toContain("\\item Maintained internal tools\n")
    expect(latex).not.toMatch(/scalability|transition/)
  })

  it("keeps a translation, and says its wording wasn't checked", async () => {
    const italian = {
      summary: "Sviluppatore backend che ha ridotto i tempi di risposta del 40% con Python.",
      experience: [{ id: "E1", bullets: ["Realizzato le API per i pagamenti in Python", "Ridotto i costi del 25%"] }],
      projects: [],
      skills: [],
    }
    const english = { ...profile, summary: "Backend developer with a focus on the APIs of the payment systems." }
    const { latex, warnings } = await new CvBuilder(pages(1)).buildCv(job, english, template, answers(italian))
    expect(latex).toContain("Realizzato le API per i pagamenti in Python")
    expect(latex).not.toContain("25")
    expect(warnings.join()).toContain("isn't in the same language")
  })

  it("doesn't move a figure from one job to another", async () => {
    const moved = { ...honest, experience: [{ id: "E2", bullets: ["Cut response time by 40%"] }] }
    const { latex } = await new CvBuilder(pages(1)).buildCv(job, profile, template, answers(moved))
    expect(latex.slice(latex.indexOf("OldCo"))).not.toContain("40\\%")
  })

  it("limits the projects as the rules say", async () => {
    const all = { ...honest, projects: ["P1", "P2", "P3", "P4"].map((id) => ({ id, description: "" })) }
    const build = (rules?: string[]) => new CvBuilder(pages(1)).buildCv(job, profile, template, answers(all), rules)
    expect((await build()).latex).not.toContain("Games")
    expect((await build(["Include at most 4 projects"])).latex).toContain("Games")
    expect(maxProjects(["Projects: max 2"])).toBe(2)
    expect(maxProjects(["Maximum 1 page"])).toBe(3)
  })

  it("says when the AI failed, and why", async () => {
    const ai = {
      generate: vi.fn(async () => {
        throw new Error("connection refused")
      }),
    }
    const result = await new CvBuilder(pages(1)).buildCv(job, profile, template, ai)
    expect(result).toMatchObject({ usedAi: false, aiError: "connection refused" })
    expect(result.latex).toContain("Cut response time by 40\\%")

    const broken = await new CvBuilder(pages(1)).buildCv(job, profile, template, { generate: async () => "no json" })
    expect(broken.usedAi).toBe(false)
    expect(broken.aiError).toContain("couldn't be used")
  })
})

describe("one page", () => {
  const ai = { generate: async () => JSON.stringify({ summary: "Works with Python.", experience: [], projects: [], skills: [] }) }

  it("makes the text smaller until it fits", async () => {
    const compiler = pages(2, 1, 2, 1)
    const { latex, pages: count, warnings } = await new CvBuilder(compiler).buildCv(job, profile, template, ai)
    expect(compiler.compile).toHaveBeenCalledTimes(4)
    expect(latex).toContain("\\documentclass[10pt")
    expect(latex).toContain("\\geometry{margin=0.75in}")
    expect([count, warnings]).toEqual([1, []])
  })

  it("then shortens it, and finally says it doesn't fit", async () => {
    const shortened = await new CvBuilder(pages(2, 2, 1)).buildCv(job, profile, template, ai)
    expect(shortened.warnings).toEqual(["Some details were left out so that the CV fits on one page."])
    const never = await new CvBuilder(pages(2)).buildCv(job, profile, template, ai)
    expect(never.warnings).toEqual(["The document takes 2 pages: shorten it to fit on one."])
    expect(never.latex).toContain("\\documentclass[11pt")
  })

  it("is left alone without the rule", async () => {
    const compiler = pages(2)
    await new CvBuilder(compiler).buildCv(job, profile, template, ai, ["Maximum 2 pages"])
    expect(compiler.compile).not.toHaveBeenCalled()
    expect(wantsOnePage(["Keep it to one page"])).toBe(true)
  })

  it("can be tightened again without piling up", () => {
    const twice = tighten(tighten(template, 3), 4)
    expect(twice.match(/AtBeginDocument/g)).toHaveLength(1)
    expect(twice).toContain("\\footnotesize")
  })

  it("counts pages from any TeX distribution", () => {
    expect(readPageCount("Output written on document.pdf (2 pages, 45231 bytes).")).toBe(2)
    expect(readPageCount("", "Output written on C:\\Users\\me\\Temp\\doc\r\nument.pdf (1 page, \r\n11749 bytes).")).toBe(1)
    expect(readPageCount("Output written on C:\\a (b)\\document.pdf (3 pages, 1 bytes).")).toBe(3)
    expect(readPageCount("no output")).toBeNull()
  })

  it("sees text that runs off the bottom of a one-box template", () => {
    const log = "Overfull \\vbox (210.5pt too high) has occurred while \\output is active []\nOutput written on document.pdf (1 page, 1 bytes)."
    expect(readPageCount(log)).toBe(2)
  })
})

describe("cover letter generation", () => {
  it("drops the duplicate greeting and signature, and unsupported claims about the candidate", async () => {
    const reply = {
      opening: "Dear Hiring Manager,\nI am applying for the Platform Engineer role at Kappa.",
      body1: "At PayCo I cut response time by 40%. I have five years of Kubernetes experience.",
      body2: "Your team of 200 people runs Kubernetes. I am eager to learn Terraform.",
      closing: "Thank you for your time. Sincerely, Mario Rossi",
    }
    const { latex, warnings } = await new CvBuilder(pages(1)).buildCoverLetter(job, profile, letter, answers(reply))
    expect(latex.match(/Dear Hiring Manager/g)).toHaveLength(1)
    expect(latex.match(/Sincerely/g)).toHaveLength(1)
    expect(latex).toContain("I cut response time by 40\\%.")
    expect(latex).not.toContain("five years of Kubernetes")
    expect(latex).toContain("Your team of 200 people runs Kubernetes.")
    expect(latex).toContain("eager to learn Terraform")
    expect(warnings).toHaveLength(1)
  })

  it("keeps a name that belongs to a sentence", () => {
    expect(withoutGreeting("I worked with Mario Rossi", "Mario Rossi")).toBe("I worked with Mario Rossi")
    expect(withoutGreeting("Thank you.\n\nBest regards,\nMario Rossi", "Mario Rossi")).toBe("Thank you.")
  })
})

describe("text from the AI", () => {
  it("undoes LaTeX and Markdown before escaping", () => {
    expect(toPlainText("**R\\&D** and \\textbf{C\\#} at 30\\%")).toBe("R&D and C# at 30%")
    expect(toTextList("\\begin{itemize}\n\\item One\n\\item Two\n\\end{itemize}")).toEqual(["One", "Two"])
    expect(escapeLatex("R&D, C#, 30%, a_b, $5")).toBe("R\\&D, C\\#, 30\\%, a\\_b, \\$5")
  })

  it("doesn't take JavaScript for Java", () => {
    const facts = new Facts("JavaScript, PostgreSQL, Python3, NodeJS")
    expect(["Java", "AWS"].map((t) => facts.hasTerm(t))).toEqual([false, false])
    expect(["SQL", "Python", "Node.js", "Node"].map((t) => facts.hasTerm(t))).toEqual([true, true, true, true])
  })
})

describe("CV import", () => {
  const cv = `Mario Rossi
mario@example.com - Torino
GitHub: mariorossi
Experience
PayCo - Backend Developer, 01/2020 - present
- Built payment APIs in Python
- Cut response time by 40%
Skills: Python, PostgreSQL (advanced)
Inglese C1
Education: Politecnico di Torino, BSc, 2019`

  const read = (data: Record<string, unknown>) => verifyImportedProfile(extractedProfileSchema.parse(data), cv)

  it("drops contacts, skills and figures the CV doesn't have", () => {
    const { profile: p, removed } = read({
      firstName: "Mario",
      lastName: "Rossi",
      email: "mario@example.com",
      phone: "+39123456789",
      location: "Torino, Italy",
      summary: "Passionate engineer delivering scalable solutions worldwide.",
      githubUrl: "https://github.com/mariorossi",
      linkedinUrl: "https://linkedin.com/in/mariorossi",
      skills: [
        { name: "Python", proficiency: 4 },
        { name: "PostgreSQL", proficiency: 4 },
        { name: "Inglese", proficiency: 1 },
        { name: "Git", proficiency: 3 },
        { name: "REST APIs", proficiency: 3 },
      ],
      experiences: [
        {
          company: "PayCo",
          position: "Backend Developer",
          startDate: "2020-01",
          achievements: ["Built payment APIs in Python", "Cut response time by 40%", "Cut costs by 25%"],
        },
        { company: "Globex", position: "Developer", startDate: "2018" },
      ],
      education: [{ institution: "Politecnico di Torino", degree: "BSc", startDate: "2016", endDate: "2019", gpa: 110 }],
    })
    expect(p).toMatchObject({ email: "mario@example.com", phone: "", location: "Torino", summary: "", linkedinUrl: "" })
    expect(p.githubUrl).toBe("https://github.com/mariorossi")
    expect(p.skills.map((s) => [s.name, s.proficiency])).toEqual([
      ["Python", 4],
      ["PostgreSQL", 4],
      ["Inglese", 5],
    ])
    expect(p.experiences).toHaveLength(1)
    expect(p.experiences[0].achievements).toHaveLength(2)
    expect(p.education[0]).toMatchObject({ startDate: "", endDate: "2019", gpa: null })
    expect(removed.join("\n")).toMatch(/Phone number[\s\S]*Skills: Git, REST APIs[\s\S]*Globex[\s\S]*25%/)
  })

  it("keeps a real phone number, without a country code the CV doesn't have", () => {
    const withPhone = `${cv}\nTel. 347 123 4567`
    const parse = (phone: string) => verifyImportedProfile(extractedProfileSchema.parse({ phone }), withPhone).profile.phone
    expect(parse("347 1234567")).toBe("347 1234567")
    expect(parse("+39 347 1234567")).toBe("347 123 4567")
  })
})
