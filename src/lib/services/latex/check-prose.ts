import {
  cutPadding,
  Facts,
  findUnsupported,
  languageOf,
  splitSentences,
  wordingSupport,
  type ClaimContext,
} from "@/lib/ai/grounding"
import type { FullProfile, JobForPrompt } from "@/types"
import { toPlainText, toTextList } from "./ai-content"
import { byNewest, experienceText, normalizeSkill, profileFacts, projectText, shorten } from "./profile-text"

// Reads what the model wrote and keeps only what the profile supports.

export interface Checked<T> {
  prose: T
  // What was taken out: feedback for the model, and a note for the user.
  problems: string[]
  // True if the text is in another language than the profile: figures and names
  // were still checked, but the wording couldn't be compared.
  translated: boolean
}

export interface CvProse {
  summary: string
  // Keyed by position in the experiences, newest first.
  bullets: Map<number, string[]>
  // index is the position in profile.projects.
  projects: Array<{ index: number; description: string }>
  skills: string[]
}

export type LetterKey = "opening" | "body1" | "body2" | "closing"
export type LetterProse = Record<LetterKey, string>
export const LETTER_KEYS: LetterKey[] = ["opening", "body1", "body2", "closing"]

// Below this, a statement is mostly about things its source never mentions.
const MIN_SUPPORT = 0.5

interface Source {
  // Facts and wording this statement has to come from.
  context: ClaimContext
  text: string
  // Set for what isn't a statement of fact ("I'm eager to learn…").
  anyWording?: boolean
}

class Checker {
  problems: string[] = []
  constructor(readonly translated: boolean) {}

  // The statement as it may be used, or "" if it isn't supported.
  check(where: string, claim: string, source: Source): string {
    const text = this.translated ? claim : cutPadding(claim, source.text)
    if (!text) return ""
    const unsupported = findUnsupported(text, source.context)
    if (unsupported.length > 0) {
      this.problems.push(`${where}: "${text}" (not in the profile: ${unsupported.join(", ")})`)
      return ""
    }
    if (!this.translated && !source.anyWording && wordingSupport(text, source.text) < MIN_SUPPORT) {
      this.problems.push(`${where}: "${text}" (the profile doesn't say this)`)
      return ""
    }
    return text
  }

  sentences(where: string, text: string, source: (sentence: string) => Source): string {
    return splitSentences(text)
      .map((sentence) => this.check(where, sentence, source(sentence)))
      .filter(Boolean)
      .join(" ")
  }
}

function isTranslated(answer: Record<string, unknown>, profile: string): boolean {
  const written = languageOf(JSON.stringify(answer))
  const own = languageOf(profile)
  return written !== null && own !== null && written !== own
}

const objects = (value: unknown): Array<Record<string, unknown>> =>
  Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === "object") : []

// "E2" → 1
function indexOf(id: unknown, prefix: string): number {
  const match = toPlainText(id).match(new RegExp(`^${prefix}(\\d+)\\b`, "i"))
  return match ? parseInt(match[1], 10) - 1 : -1
}

const postingText = (job: JobForPrompt) => `${job.description ?? ""}\n${(job.requirements ?? []).join("\n")}`
const employerText = (job: JobForPrompt) => `${job.title}\n${job.company}\n${job.location ?? ""}`

export function checkCv(answer: Record<string, unknown>, job: JobForPrompt, profile: FullProfile): Checked<CvProse> {
  const own = profileFacts(profile)
  const checker = new Checker(isTranslated(answer, own))
  const everything = new Facts(own)
  const posting = new Facts(postingText(job))
  const employer = new Facts(employerText(job))

  const summary = checker.sentences("Summary", toPlainText(answer.summary), () => ({
    context: { numbers: everything, terms: everything, job: posting, allowed: employer },
    text: `${own}\n${employerText(job)}`,
  }))

  const bullets = new Map<number, string[]>()
  const experiences = byNewest(profile.experiences)
  for (const item of objects(answer.experience)) {
    const index = indexOf(item.id, "E")
    const experience = experiences[index]
    if (!experience || bullets.has(index)) continue
    // A result belongs to the job it was achieved in, so figures and wording
    // are checked against that entry alone.
    const text = experienceText(experience)
    const source = { context: { numbers: new Facts(text), terms: everything, job: posting }, text }
    const where = `${experience.position} at ${experience.company}`
    const written = toTextList(item.bullets)
    const kept = written.map((bullet) => checker.check(where, bullet, source)).filter(Boolean)
    // With nothing usable left, the candidate's own words are shown instead.
    if (kept.length > 0 || written.length === 0) bullets.set(index, kept)
  }

  const projects: CvProse["projects"] = []
  for (const item of objects(answer.projects)) {
    const index = indexOf(item.id, "P")
    const project = profile.projects[index]
    if (!project || projects.some((p) => p.index === index)) continue
    const text = projectText(project)
    const facts = new Facts(text)
    const description = checker.check(`Project ${project.name}`, toPlainText(item.description), {
      context: { numbers: facts, terms: facts, job: posting, allowed: employer },
      text,
    })
    projects.push({ index, description: description || shorten(project.description || "", 250) })
  }

  const { problems, translated } = checker
  if (!summary && bullets.size === 0 && projects.length === 0 && problems.length === 0) throw new Error("it was empty")

  const known = new Map(profile.skills.map((s) => [normalizeSkill(s.name), s.name]))
  const listed = typeof answer.skills === "string" ? answer.skills.split(",") : answer.skills
  const skills = toTextList(listed)
    .map((name) => known.get(normalizeSkill(name)))
    .filter((name): name is string => Boolean(name))

  return { prose: { summary, bullets, projects, skills }, problems, translated }
}

const FIRST_PERSON = /\b(?:I|my|mine|me|io|mio|mia|miei|mie|ho|sono)\b/i
// "I'm eager to learn Kubernetes" doesn't claim to know it.
const NOT_A_CLAIM = /\b(?:learn|learning|eager|keen|curious|interested in|haven't|have not|not yet|new to|imparare)\b/i

export function checkCoverLetter(
  answer: Record<string, unknown>,
  job: JobForPrompt,
  profile: FullProfile
): Checked<LetterProse> {
  const own = profileFacts(profile)
  const everything = `${own}\n${employerText(job)}\n${postingText(job)}`
  const checker = new Checker(isTranslated(answer, own))
  const ownFacts = new Facts(own)
  const bothFacts = new Facts(everything)
  const posting = new Facts(postingText(job))
  const employer = new Facts(employerText(job))

  // What the letter says about the company may come from the posting; what it
  // says about the candidate may not.
  const source = (sentence: string): Source => ({
    context:
      FIRST_PERSON.test(sentence) && !NOT_A_CLAIM.test(sentence)
        ? { numbers: ownFacts, terms: ownFacts, job: posting, allowed: employer }
        : { numbers: bothFacts, terms: bothFacts },
    text: everything,
    anyWording: NOT_A_CLAIM.test(sentence),
  })

  const prose = {} as LetterProse
  for (const key of LETTER_KEYS) {
    const text = withoutGreeting(toPlainText(answer[key]), profile.name)
    // The closing is courtesy, with nothing to look up.
    prose[key] = key === "closing" && text.length < 400 && findUnsupported(text, source(text).context).length === 0
      ? text
      : checker.sentences("Letter", text, source)
  }
  const { problems, translated } = checker
  if (LETTER_KEYS.every((key) => !prose[key]) && problems.length === 0) throw new Error("it was empty")
  return { prose, problems, translated }
}

// The templates already have the greeting and the signature.
export function withoutGreeting(text: string, name: string): string {
  const signature = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return text
    .replace(/^(?:dear|hello|hi|gentile|spettabile|egregio)\b[^,:.!\n]{0,80}[,:!]\s*/i, "")
    .replace(new RegExp(`(?<=[.!?,]\\s*)(?:${signature ? `${signature}|` : ""}\\[your name\\])[.\\s]*$`, "i"), "")
    .replace(
      /(?<=^|[.!?]\s*)(?:yours (?:sincerely|faithfully|truly)|sincerely(?: yours)?|(?:kind|best|warm)(?:est)? regards|regards|respectfully|cordiali saluti|distinti saluti)[,.\s]*$/i,
      ""
    )
    .trim()
}
