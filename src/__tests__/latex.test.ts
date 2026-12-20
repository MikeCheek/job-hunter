import { execFileSync } from "child_process"
import { describe, expect, it } from "vitest"
import { CvBuilder } from "@/lib/services/latex/builder"
import { LatexCompiler } from "@/lib/services/latex/compiler"
import type { FullProfile } from "@/types"

const now = new Date("2024-03-01")

function profile(overrides: Partial<FullProfile> = {}): FullProfile {
  return {
    id: "p",
    name: "Mario Rossi",
    email: null,
    phone: null,
    location: null,
    linkedInUrl: null,
    portfolioUrl: null,
    githubUsername: null,
    kaggleUsername: null,
    summary: null,
    profilePictureUrl: null,
    createdAt: now,
    updatedAt: now,
    skills: [],
    experiences: [],
    education: [],
    projects: [],
    certifications: [],
    ...overrides,
  }
}

describe("LaTeX escaping (fallback content)", () => {
  const builder = new CvBuilder()

  it("escapes every special character exactly once", () => {
    const content = builder.buildFallbackContent(
      profile({ name: "A_B & Co", summary: "C:\\path {x} 50% #1 $5 ~ ^" })
    )
    expect(content.CANDIDATE_NAME).toBe("A\\_B \\& Co")
    expect(content.CANDIDATE_SUMMARY).toBe(
      "C:\\textbackslash{}path \\{x\\} 50\\% \\#1 \\$5 \\textasciitilde{} \\textasciicircum{}"
    )
  })

  it("strips emoji, which pdflatex cannot render", () => {
    const content = builder.buildFallbackContent(profile({ summary: "Hi 🚀 there" }))
    expect(content.CANDIDATE_SUMMARY).toBe("Hi  there")
  })
})

describe("replacePlaceholders", () => {
  const builder = new CvBuilder()

  it("inserts values literally, including $ sequences", () => {
    const out = builder.replacePlaceholders("A \\CANDIDATE_NAME B", { CANDIDATE_NAME: "cost \\$$100 $& $1" })
    expect(out).toBe("A cost \\$$100 $& $1 B")
  })

  it("does not replace a longer placeholder that shares a prefix", () => {
    const out = builder.replacePlaceholders("\\CANDIDATE_NAME \\CANDIDATE_NAMEX", { CANDIDATE_NAME: "x" })
    expect(out).toBe("x \\CANDIDATE_NAMEX")
  })
})

let hasPdflatex = false
try {
  execFileSync("pdflatex", ["--version"], { stdio: "ignore" })
  hasPdflatex = true
} catch {
  hasPdflatex = false
}

describe.skipIf(!hasPdflatex)("LatexCompiler sandboxing", () => {
  const compiler = new LatexCompiler()
  const doc = (body: string) => `\\documentclass{article}\\begin{document}${body}\\end{document}`

  it("compiles a normal document", async () => {
    const { pdf, pageCount } = await compiler.compile(doc("Hello"))
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF")
    expect(pageCount).toBe(1)
  }, 60_000)

  it.each(["\\input{/etc/hostname}", "\\input{../../../etc/hostname}"])(
    "refuses to read files outside the build directory: %s",
    async (body) => {
      await expect(compiler.compile(doc(`X${body}`))).rejects.toThrow(/LaTeX compilation error/)
    },
    60_000
  )
})
