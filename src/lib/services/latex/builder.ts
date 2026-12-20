import * as fs from "fs"
import * as path from "path"
import { extractJsonFromAiResponse } from "@/lib/ai/json-extraction"
import { DEFAULT_COVER_LETTER_RULES, DEFAULT_CV_RULES } from "@/lib/services/latex/rules"
import type { FullProfile, JobForPrompt } from "@/types"
import { escapeLatex } from "./ai-content"
import { checkCoverLetter, checkCv, LETTER_KEYS, type Checked, type CvProse, type LetterKey } from "./check-prose"
import { LatexCompiler } from "./compiler"
import { fitOnePage, TIGHTEST, tighten, wantsOnePage } from "./page-fit"
import { byNewest, dateRange, formatYear, normalizeSkill, profileSections, shorten } from "./profile-text"

// How a document is written: the model only supplies prose (a summary, bullet
// points, a sentence per project, letter paragraphs). Everything that is plain
// fact — names, contacts, employers, dates, degrees, certifications, the list
// of skills — is filled in from the profile by code, and the prose is checked
// against the profile before it's used.

// Anything that can turn a prompt into text — AiService satisfies it; a
// stub that throws makes the builder use its non-AI fallback content.
export interface AiAdapter {
  generate(prompt: string): Promise<string>
}

export interface BuildResult {
  latex: string
  usedAi: boolean
  // Why the AI wasn't used. Set whenever usedAi is false.
  aiError?: string
  // Things the user should know before sending the document.
  warnings: string[]
  pages: number | null
}

type Experience = FullProfile["experiences"][number]

const DEFAULT_MAX_PROJECTS = 3
const MAX_SKILLS = 24
const MAX_BULLETS = 4
const MAX_JOB_TEXT = 6000

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err))

function jobSection(job: JobForPrompt): string {
  const requirements = job.requirements ?? []
  return `Title: ${job.title}
Company: ${job.company}
${job.location ? `Location: ${job.location}\n` : ""}Description: ${(job.description || "(none)").slice(0, MAX_JOB_TEXT)}
${requirements.length > 0 ? `Requirements: ${requirements.join("; ")}` : ""}`.trim()
}

const HONESTY = `Never invent anything. The text goes out under the candidate's name and gets checked in interviews:
- Use a number only if it is written in that same part of the profile, with the same meaning. If the profile says 40%, write 40%. If it gives no number, write none.
- Mention a tool, language or method only if it's in the candidate's profile. If the job asks for something the candidate doesn't have, leave it out; don't hint at it.
- Don't add results, responsibilities, team sizes or clients that the profile doesn't state. You may shorten, choose and reorder, and rephrase lightly: stay close to the profile's own words.
- Don't pad a short entry with qualities it doesn't mention ("ensuring scalability", "high availability", "collaborated with teams"). One plain, true bullet is better than three vague ones.`

const PLAIN = `Write plain text: no LaTeX, no Markdown, no emoji. Never write "N/A" or "None": use an empty string or an empty list instead.`

function rulesSection(rules: string[]): string {
  return `## Rules set by the candidate
Follow these too, unless one would need invented facts:
${rules.map((r) => `- ${r}`).join("\n")}`
}

// "Include at most 3 of the most relevant projects" → 3
export function maxProjects(rules: string[]): number {
  for (const rule of rules) {
    const match = rule.match(/\b(\d+)\b[^.;]{0,40}\bproject|\bproject\w*\b[^.;\d]{0,25}\b(\d+)\b/i)
    if (match) return parseInt(match[1] ?? match[2], 10)
  }
  return DEFAULT_MAX_PROJECTS
}

function externalLink(url: string | null | undefined): string {
  const value = (url || "").trim().replace(/[\\{}\s]/g, "")
  if (!value) return ""
  const href = /^https?:\/\//i.test(value) ? value : `https://${value}`
  const label = href.replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/$/, "")
  return `\\href{${href.replace(/[%#&]/g, (ch) => `\\${ch}`)}}{${escapeLatex(label)}}`
}

function contactFields(profile: FullProfile): Record<string, string> {
  const github = (profile.githubUsername || "").trim().replace(/^@/, "")
  const links = [
    externalLink(profile.linkedInUrl),
    externalLink(github && !github.includes("/") ? `github.com/${github}` : github),
    externalLink(profile.portfolioUrl),
  ].filter(Boolean)
  const contacts = [profile.email, profile.phone, profile.location].map(escapeLatex).filter(Boolean)
  const line = (parts: string[]) => parts.join(" $\\cdot$ ")
  return {
    CANDIDATE_NAME: escapeLatex(profile.name) || "Candidate",
    CANDIDATE_EMAIL: escapeLatex(profile.email),
    CANDIDATE_PHONE: escapeLatex(profile.phone),
    CANDIDATE_LOCATION: escapeLatex(profile.location),
    CANDIDATE_LINKS_LINE: line(links),
    CANDIDATE_CONTACT_LINE: [line(contacts), line(links)].filter(Boolean).join("\\\\\n  "),
    CANDIDATE_CONTACT_STACK: [...contacts, ...links].join("\\\\\n  ") || "~",
  }
}

// "Example S.p.A." already ends with one.
const sentenceEnd = (text: string) => (text.endsWith(".") ? text : `${text}.`)

const itemize = (items: string[]) =>
  items.length > 0
    ? `\\begin{itemize}[leftmargin=*,itemsep=2pt,topsep=2pt]\n${items.map((i) => `\\item ${i}`).join("\n")}\n\\end{itemize}`
    : ""

function renderExperience(e: Experience, bullets: string[]): string {
  const details = [dateRange(e.startDate, e.endDate, e.current), e.location].filter(Boolean).map(escapeLatex).join(", ")
  const head = `\\textbf{${escapeLatex(e.position)}} -- ${escapeLatex(e.company)}${details ? ` \\hfill {\\small ${details}}` : ""}`
  return `${head}\\par\n${itemize(bullets.map(escapeLatex))}`
}

function ownBullets(e: Experience): string[] {
  const description = e.description?.trim()
  return [...(description ? [shorten(description, 300)] : []), ...e.achievements].slice(0, MAX_BULLETS)
}

// Less text at each step, for a CV that is too long at any readable size.
interface Trim {
  bullets: number
  projects: number
  summarySentences: number
}
const TRIMS: Trim[] = [
  { bullets: 3, projects: 3, summarySentences: 3 },
  { bullets: 2, projects: 2, summarySentences: 2 },
  { bullets: 1, projects: 1, summarySentences: 2 },
]

function renderCv(
  profile: FullProfile,
  prose: CvProse | null,
  projectLimit: number,
  trim?: Trim
): Record<string, string> {
  const projects = prose
    ? prose.projects.map(({ index, description }) => ({ project: profile.projects[index], description }))
    : profile.projects.map((project) => ({ project, description: shorten(project.description || "", 250) }))

  const ordered = [...(prose?.skills ?? []), ...profile.skills.map((s) => s.name)]
  const skills = [...new Map(ordered.map((name) => [normalizeSkill(name) || name, name])).values()]

  const summary = prose?.summary || profile.summary || ""
  return {
    CANDIDATE_SUMMARY: escapeLatex(trim ? shorten(summary, trim.summarySentences * 140) : summary),
    CANDIDATE_SKILLS: skills.slice(0, MAX_SKILLS).map(escapeLatex).join(", "),
    CANDIDATE_EXPERIENCE: byNewest(profile.experiences)
      .map((e, i) => renderExperience(e, (prose?.bullets.get(i) ?? ownBullets(e)).slice(0, trim?.bullets ?? MAX_BULLETS)))
      .join("\n"),
    CANDIDATE_EDUCATION: itemize(
      byNewest(profile.education).map((e) => {
        const years = dateRange(e.startDate, e.endDate, false, formatYear)
        const field = e.field ? ` in ${escapeLatex(e.field)}` : ""
        return `\\textbf{${escapeLatex(e.degree)}${field}} -- ${escapeLatex(e.institution)}${years ? ` (${years})` : ""}`
      })
    ),
    CANDIDATE_PROJECTS: itemize(
      projects.slice(0, Math.min(projectLimit, trim?.projects ?? projectLimit)).map(({ project, description }) => {
        const text = description || project.technologies.join(", ")
        return `\\textbf{${escapeLatex(project.name)}}${text ? ` -- ${escapeLatex(text)}` : ""}`
      })
    ),
    CANDIDATE_CERTIFICATIONS: itemize(
      profile.certifications.map((c) => [c.name, c.issuer, formatYear(c.date)].filter(Boolean).map(escapeLatex).join(" -- "))
    ),
  }
}

// Removes a %%SECTION:X_START%%...%%SECTION:X_END%% block entirely when it
// would be a heading with nothing under it.
function stripEmptySections(latex: string, content: Record<string, string>): string {
  return latex.replace(
    /[ \t]*%%SECTION:(\w+)_START%%\n?([\s\S]*?)[ \t]*%%SECTION:\1_END%%\n?/g,
    (_, name: string, body: string) => (content[`CANDIDATE_${name}`] ? body : "")
  )
}

function parseObject(response: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(extractJsonFromAiResponse(response))
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("it isn't a JSON object")
  return parsed as Record<string, unknown>
}

export class CvBuilder {
  constructor(private compiler: Pick<LatexCompiler, "compile"> = new LatexCompiler()) {}

  private buildPhotoInclude(profilePictureUrl: string | null): string {
    // The stored URL has had several forms over time; the file itself is
    // always public/uploads/<filename>.
    const filename = (profilePictureUrl || "").split("/").pop() || ""
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png)$/i.test(filename)) return ""
    if (!fs.existsSync(path.join(process.cwd(), "public", "uploads", filename))) return ""
    // Referenced relatively: the compiler copies the file next to the .tex
    // (absolute paths are blocked by its paranoid kpathsea settings).
    return `\\raisebox{-0.5\\height}{\\includegraphics[width=1.8cm,height=1.8cm,keepaspectratio]{uploads/${filename}}}`
  }

  // Asks, checks the answer, and asks once more if it was unusable or claimed
  // things the profile doesn't support. Whatever still fails is left out.
  private async write<T>(
    prompt: string,
    ai: AiAdapter,
    check: (answer: Record<string, unknown>) => Checked<T>
  ): Promise<{ result: Checked<T> | null; error?: string }> {
    let best: Checked<T> | null = null
    let error: string | undefined
    for (let attempt = 0; attempt < 2; attempt++) {
      const feedback = best
        ? `\n\n## Corrections\nYour previous answer contained claims the profile doesn't support:\n${best.problems.map((p) => `- ${p}`).join("\n")}\nWrite the whole JSON object again without them. Use only what the profile says.`
        : ""
      let response: string
      try {
        response = await ai.generate(prompt + feedback)
      } catch (err) {
        // Not asked again: the AI service has already done its own retries.
        error = errorText(err)
        break
      }
      try {
        const checked = check(parseObject(response))
        if (!best || checked.problems.length < best.problems.length) best = checked
        if (best.problems.length === 0) break
      } catch (err) {
        error = `The AI's answer couldn't be used: ${errorText(err)}`
      }
    }
    if (!best) console.warn("[documents] AI writing failed, using the profile's own text:", error)
    return { result: best, error: best ? undefined : error }
  }

  async buildCv(
    job: JobForPrompt,
    profile: FullProfile,
    templateLatex: string,
    ai: AiAdapter,
    rules?: string[]
  ): Promise<BuildResult> {
    const effectiveRules = rules && rules.length > 0 ? rules : DEFAULT_CV_RULES
    const projectLimit = maxProjects(effectiveRules)
    const prompt = `Write the text of a CV for this candidate, tailored to this job.

## Job
${jobSection(job)}

## Candidate profile
${profileSections(profile)}

## Honesty
${HONESTY}

${rulesSection(effectiveRules)}

## What to write
- summary: 2-3 sentences on what the candidate has done that matters for THIS job. Be concrete; avoid phrases that fit anyone ("results-driven", "passionate").
- experience: one item for EVERY entry E1, E2…, with up to ${MAX_BULLETS} bullets, the most relevant to the job first. Base them on that entry's own description and achievements, and keep its figures exactly as they are. Use an empty bullet list if the entry has nothing relevant.
- projects: the ${projectLimit} most relevant at most, by id, each with one sentence on what it is and which of its technologies matter here. Only projects from the list.
- skills: names copied exactly from the candidate's skills, the most relevant to the job first.

Job titles, companies, dates, education, certifications and contact details are added automatically: don't repeat them.

${PLAIN}

Return only this JSON object:
{"summary": "…", "experience": [{"id": "E1", "bullets": ["…"]}], "projects": [{"id": "P1", "description": "…"}], "skills": ["…"]}`

    const { result, error } = await this.write(prompt, ai, (answer) => checkCv(answer, job, profile))

    const prose = result?.prose ?? null
    const photo = this.buildPhotoInclude(profile.profilePictureUrl)
    const render = (trim?: Trim) =>
      this.fill(templateLatex, {
        ...contactFields(profile),
        ...renderCv(profile, prose, projectLimit, trim),
        CANDIDATE_PHOTO: photo,
        CANDIDATE_PHOTO_LINE: photo ? `${photo}\\\\[6pt]` : "",
      })

    return this.finish(
      render(),
      TRIMS.map((trim) => () => render(trim)),
      { usedAi: prose !== null, aiError: error, removed: result?.problems ?? [], translated: result?.translated ?? false, onePage: wantsOnePage(effectiveRules) }
    )
  }

  async buildCoverLetter(
    job: JobForPrompt,
    profile: FullProfile,
    templateLatex: string,
    ai: AiAdapter,
    rules?: string[]
  ): Promise<BuildResult> {
    const effectiveRules = rules && rules.length > 0 ? rules : DEFAULT_COVER_LETTER_RULES
    const prompt = `Write a cover letter from this candidate for this job.

## Job
${jobSection(job)}

## Candidate profile
${profileSections(profile)}

## Honesty
${HONESTY}

${rulesSection(effectiveRules)}

## What to write
- opening: the role applied for, and the strongest real link between the candidate and this job.
- body1 and body2: one or two experiences or projects from the profile that connect most directly to what the job needs. Explain the connection; don't retell the CV.
- closing: a short, plain ending.
Write in the first person, like a real person, with concrete things from this posting rather than phrases such as "I am excited about this opportunity". About 250 words in all.
The greeting ("Dear…"), the sign-off ("Sincerely") and the name are added automatically: leave them out.

${PLAIN}

Return only this JSON object:
{"opening": "…", "body1": "…", "body2": "…", "closing": "…"}`

    const { result, error } = await this.write(prompt, ai, (answer) => checkCoverLetter(answer, job, profile))

    const plain = this.buildFallbackCoverContent(profile, job)
    const own: Record<LetterKey, string> = {
      opening: plain.CANDIDATE_OPENING_PARAGRAPH,
      body1: plain.CANDIDATE_BODY_PARAGRAPH_1,
      body2: plain.CANDIDATE_BODY_PARAGRAPH_2,
      closing: plain.CANDIDATE_CLOSING_PARAGRAPH,
    }
    const text = { ...own }
    if (result) for (const key of LETTER_KEYS) text[key] = escapeLatex(result.prose[key])
    const latex = this.fill(templateLatex, {
      ...contactFields(profile),
      JOB_COMPANY: escapeLatex(job.company),
      CANDIDATE_OPENING_PARAGRAPH: text.opening || own.opening,
      // Everything in the middle was unsupported: say it in the profile's words.
      CANDIDATE_BODY_PARAGRAPH_1: text.body1 || (text.body2 ? "" : own.body1),
      CANDIDATE_BODY_PARAGRAPH_2: text.body2,
      CANDIDATE_CLOSING_PARAGRAPH: text.closing || own.closing,
    })

    return this.finish(latex, [], {
      usedAi: result !== null,
      aiError: error,
      removed: result?.problems ?? [],
      translated: result?.translated ?? false,
      onePage: wantsOnePage(effectiveRules),
    })
  }

  private fill(template: string, content: Record<string, string>): string {
    const latex = this.replacePlaceholders(stripEmptySections(template, content), content)
    return content.CANDIDATE_PHOTO && latex.includes("\\includegraphics") && !latex.includes("graphicx")
      ? latex.replace("\\begin{document}", "\\usepackage{graphicx}\n\\begin{document}")
      : latex
  }

  private async finish(
    latex: string,
    shorter: Array<() => string>,
    info: { usedAi: boolean; aiError?: string; removed: string[]; translated: boolean; onePage: boolean }
  ): Promise<BuildResult> {
    const warnings: string[] = []
    if (info.removed.length > 0) {
      const count = info.removed.length === 1 ? "a statement" : `${info.removed.length} statements`
      warnings.push(`Left out ${count} your profile doesn't support. ${info.removed.slice(0, 3).join("; ")}`)
    }

    if (info.translated) {
      warnings.push(
        "The text isn't in the same language as your profile, so only its figures and names could be checked. Read it carefully."
      )
    }

    let pages: number | null = null
    if (info.onePage) {
      try {
        let fitted = await fitOnePage(this.compiler, latex)
        // Still too long at the smallest readable size: shorten the text.
        if (fitted.pages !== null && fitted.pages > 1) {
          for (const render of shorter) {
            const attempt = tighten(render(), TIGHTEST)
            const { pdf, pageCount } = await this.compiler.compile(attempt)
            if (pageCount !== 1) continue
            fitted = { latex: attempt, pdf, pages: 1 }
            warnings.push("Some details were left out so that the CV fits on one page.")
            break
          }
        }
        latex = fitted.latex
        pages = fitted.pages
        if (pages !== null && pages > 1) warnings.push(`The document takes ${pages} pages: shorten it to fit on one.`)
      } catch (err) {
        // Saving compiles again, and reports the error if it's a real one.
        console.warn("[documents] Could not check the page count:", errorText(err).split("\n")[0])
        warnings.push("The page count couldn't be checked: save the document to see the PDF.")
      }
    }
    return {
      latex,
      usedAi: info.usedAi,
      ...(info.usedAi ? {} : { aiError: info.aiError ?? "No AI provider configured" }),
      warnings,
      pages,
    }
  }

  // The CV's content straight from the profile, without AI.
  buildFallbackContent(profile: FullProfile): Record<string, string> {
    return { ...contactFields(profile), ...renderCv(profile, null, DEFAULT_MAX_PROJECTS) }
  }

  buildFallbackCoverContent(profile: FullProfile, job: JobForPrompt): Record<string, string> {
    const latest = byNewest(profile.experiences)[0]
    const skills = profile.skills.slice(0, 6).map((s) => s.name).join(", ")
    const role = latest
      ? `${latest.current ? "I currently work" : "Most recently I worked"} as ${latest.position} at ${sentenceEnd(latest.company)} ${shorten(latest.description || "", 300)}`
      : ""
    return {
      ...contactFields(profile),
      CANDIDATE_OPENING_PARAGRAPH: escapeLatex(
        `I am writing to apply for the ${job.title} position at ${sentenceEnd(job.company)} ${shorten(profile.summary || "", 400)}`.trim()
      ),
      CANDIDATE_BODY_PARAGRAPH_1: escapeLatex(role.trim()),
      CANDIDATE_BODY_PARAGRAPH_2: skills ? escapeLatex(`My skills include ${skills}.`) : "",
      CANDIDATE_CLOSING_PARAGRAPH:
        "Thank you for considering my application. I would welcome the opportunity to talk about the role, and I look forward to hearing from you.",
    }
  }

  replacePlaceholders(template: string, content: Record<string, string>): string {
    let result = template
    for (const [key, value] of Object.entries(content)) {
      // Function replacer: the content can contain "$", which a string
      // replacement would interpret as $&, $1, $$ patterns. \b stops
      // \CANDIDATE_X matching \CANDIDATE_XY.
      result = result.replace(new RegExp(`\\\\${key}\\b`, "g"), () => value)
    }
    return result
  }
}
