import { splitSentences } from "@/lib/ai/grounding"
import type { FullProfile } from "@/types"

// The profile as text: what the model gets to read, and what its claims are
// checked against.

type Experience = FullProfile["experiences"][number]
type Project = FullProfile["projects"][number]
type Education = FullProfile["education"][number]

const MAX_PROJECTS = 25

// Dates are stored as midnight UTC; the local timezone could show the month
// before.
function formatMonthYear(date: Date | string | null | undefined): string {
  if (!date) return ""
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return ""
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
}

export function formatYear(date: Date | string | null | undefined): string {
  if (!date) return ""
  const d = new Date(date)
  return Number.isNaN(d.getTime()) ? "" : String(d.getUTCFullYear())
}

export function dateRange(start: Date | null, end: Date | null, current = false, format = formatMonthYear): string {
  return [...new Set([format(start), current ? "Present" : format(end)].filter(Boolean))].join(" – ")
}

export function byNewest<T extends { startDate: Date; endDate: Date | null; current?: boolean }>(items: T[]): T[] {
  const ended = (item: T) => (item.current ? Infinity : new Date(item.endDate ?? item.startDate).getTime())
  return [...items].sort((a, b) => {
    const [endA, endB] = [ended(a), ended(b)]
    return endA === endB ? new Date(b.startDate).getTime() - new Date(a.startDate).getTime() : endB - endA
  })
}

export const normalizeSkill = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}+#]/gu, "")

// The longest start of the text that ends on a sentence.
export function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim()
  if (clean.length <= max) return clean
  let out = ""
  for (const sentence of splitSentences(clean)) {
    if (out && `${out} ${sentence}`.length > max) break
    out = out ? `${out} ${sentence}` : sentence
  }
  return out.length <= max * 1.5 ? out : `${out.slice(0, max).replace(/\s+\S*$/, "")}…`
}

function yearsOfExperience(profile: FullProfile): number {
  const ranges = profile.experiences
    .map((e) => [new Date(e.startDate).getTime(), e.current || !e.endDate ? Date.now() : new Date(e.endDate).getTime()])
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0])
  let total = 0
  let reached = 0
  for (const [from, to] of ranges) {
    // Overlapping jobs count once.
    total += Math.max(0, to - Math.max(from, reached))
    reached = Math.max(reached, to)
  }
  return total / (365.25 * 24 * 3600 * 1000)
}

export function experienceText(e: Experience): string {
  return [
    `${e.position} at ${e.company}${e.location ? `, ${e.location}` : ""} (${dateRange(e.startDate, e.endDate, e.current)})`,
    e.description,
    ...e.achievements.map((a) => `- ${a}`),
  ]
    .filter(Boolean)
    .join("\n")
}

export function projectText(p: Project): string {
  return [
    `${p.name}${p.technologies.length > 0 ? ` [${p.technologies.join(", ")}]` : ""}`,
    p.description,
    ...p.highlights.map((h) => `- ${h}`),
  ]
    .filter(Boolean)
    .join("\n")
}

function educationText(e: Education): string {
  return [
    `${e.degree}${e.field ? ` in ${e.field}` : ""}, ${e.institution} (${dateRange(e.startDate, e.endDate, false, formatYear)})`,
    e.gpa ? `Grade ${e.gpa}` : "",
    e.description,
  ]
    .filter(Boolean)
    .join(". ")
}

export function profileSections(profile: FullProfile): string {
  const years = yearsOfExperience(profile)
  const list = (items: string[]) => items.join("\n\n") || "(none)"
  return `Name: ${profile.name}
Location: ${profile.location || "(not given)"}
Own summary: ${profile.summary || "(none)"}
${years >= 1 ? `Total work experience: ${Math.floor(years)} years\n` : ""}Skills: ${profile.skills.map((s) => s.name).join(", ") || "(none)"}

Experience:
${list(byNewest(profile.experiences).map((e, i) => `E${i + 1}: ${experienceText(e)}`))}

Projects:
${list(profile.projects.slice(0, MAX_PROJECTS).map((p, i) => `P${i + 1}: ${projectText(p)}`))}

Education:
${list(byNewest(profile.education).map(educationText))}

Certifications: ${profile.certifications.map((c) => c.name).join(", ") || "(none)"}`
}

// Everything the candidate says about themselves: the only source of truth for
// what a document may claim.
export function profileFacts(profile: FullProfile): string {
  const years = yearsOfExperience(profile)
  return [
    profile.name,
    profile.location,
    profile.summary,
    years >= 1 ? `${Math.floor(years)} years` : "",
    profile.skills.map((s) => s.name).join(", "),
    ...profile.experiences.map(experienceText),
    ...profile.projects.map(projectText),
    ...profile.education.map(educationText),
    ...profile.certifications.map((c) => `${c.name}, ${c.issuer ?? ""} ${formatYear(c.date)}`),
  ]
    .filter(Boolean)
    .join("\n")
}
