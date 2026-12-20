import { Facts, findUnsupported, splitSentences } from "@/lib/ai/grounding"
import type { ExtractedProfile } from "@/lib/ai/schemas/extracted-profile"

// Compares what the model read from a CV with the CV itself, and drops what
// isn't there. Contacts, skills and figures are exactly what models make up
// when a CV doesn't mention them.

export interface VerifiedProfile {
  profile: ExtractedProfile
  // What was left out, in words for the user.
  removed: string[]
}

const digits = (text: string) => text.replace(/\D/g, "")

// The number as the CV has it, without a country code the model added.
function verifiedPhone(phone: string, cvText: string): string {
  const all = digits(phone)
  if (all.length < 6) return ""
  const find = (number: string) =>
    cvText.match(new RegExp(`(?<!\\d)${number.split("").join("[ ().\\-/]*")}(?!\\d)`))?.[0].trim()
  if (find(all)) return phone
  for (let code = 1; code <= 3; code++) {
    const local = all.slice(code)
    const written = local.length >= 7 ? find(local) : undefined
    if (written) return written
  }
  return ""
}

const LEVEL_WORDS =
  /\b(?:basic|beginner|elementary|intermediate|advanced|expert|proficient|fluent|native|mother tongue|base|intermedio|avanzato|esperto|madrelingua|[abc][12]|[1-5]\s?\/\s?5)\b|[★●■]/i

// Language levels, on the app's scale of 1 to 5.
const CEFR: Record<string, number> = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 5 }

export function verifyImportedProfile(data: ExtractedProfile, cvText: string): VerifiedProfile {
  const facts = new Facts(cvText)
  const compact = cvText.toLowerCase().replace(/\s+/g, "")
  const removed: string[] = []
  const drop = (what: string) => {
    removed.push(what)
    return ""
  }

  const present = (value: string) => !value || facts.hasPhrase(value)
  const keep = (value: string, what: string) => (present(value) ? value : drop(`${what} "${value}"`))
  const address = (url: string, what: string) => {
    if (!url) return ""
    const bare = url.toLowerCase().replace(/^https?:\/\/(?:www\.)?/, "").replace(/\/+$/, "")
    if (compact.includes(bare.replace(/\s+/g, ""))) return url
    // "GitHub: mariorossi" is enough for github.com/mariorossi.
    const [host, ...path] = bare.split("/")
    const user = path[path.length - 1] ?? ""
    const site = host.split(".").slice(-2)[0]
    return user.length > 2 && compact.includes(user) && compact.includes(site) ? url : drop(`${what} ${url}`)
  }
  const date = (value: string) => {
    const year = value.match(/\d{4}/)?.[0]
    // "09/21" counts for 2021.
    return year && (cvText.includes(year) || new RegExp(`[/.\\-'’]${year.slice(2)}\\b`).test(cvText)) ? value : ""
  }
  const supported = (claim: string) => findUnsupported(claim, { numbers: facts, terms: facts }).length === 0
  const prose = (text: string, what: string) =>
    splitSentences(text)
      .filter((sentence) => supported(sentence) || Boolean(drop(`${what}: "${sentence}"`)))
      .join(" ")
  const lines = (items: string[], what: string) =>
    items.filter((item) => item.trim() && (supported(item) || Boolean(drop(`${what}: "${item}"`))))
  const knows = (name: string) =>
    facts.hasPhrase(name) || name.split(/[\s/&,]+/).filter((w) => w.length > 1 || /[A-Z]/.test(w)).every((w) => facts.hasTerm(w))

  // A level counts only if the CV gives one next to the skill.
  const level = (skill: string, value: number | null) => {
    const line = cvText.split("\n").find((l) => l.toLowerCase().includes(skill.toLowerCase()) && LEVEL_WORDS.test(l))
    if (!line) return null
    const cefr = line.slice(line.toLowerCase().indexOf(skill.toLowerCase()) + skill.length).match(/^\W{0,3}([ABC][12])\b/i)?.[1]
    return cefr ? CEFR[cefr.toUpperCase()] : value
  }

  const phone = verifiedPhone(data.phone, cvText)
  if (data.phone && !phone) drop(`Phone number ${data.phone}`)
  const email = data.email && !compact.includes(data.email.toLowerCase()) ? drop(`Email ${data.email}`) : data.email

  // A summary the CV doesn't have would be the model's own writing.
  const summaryWords = data.summary.toLowerCase().match(/\p{L}{4,}/gu) ?? []
  const known = summaryWords.filter((w) => compact.includes(w)).length
  const summary =
    summaryWords.length > 0 && known / summaryWords.length < 0.85
      ? drop("A summary that isn't in the CV")
      : prose(data.summary, "Summary")

  const unknownSkills: string[] = []
  const skills = data.skills
    .filter((s) => knows(s.name) || (unknownSkills.push(s.name), false))
    .map((s) => ({ ...s, proficiency: level(s.name, s.proficiency) }))
  if (unknownSkills.length > 0) drop(`Skills: ${unknownSkills.join(", ")}`)

  const experiences = data.experiences
    .filter((e) => present(e.company) || Boolean(drop(`Job at "${e.company}"`)))
    .map((e) => {
      const what = e.position || e.company
      return {
        ...e,
        location: e.location.split(",").map((p) => p.trim()).filter((p) => p && present(p)).join(", "),
        startDate: date(e.startDate),
        endDate: date(e.endDate),
        description: prose(e.description, what),
        achievements: lines(e.achievements, what),
      }
    })

  const education = data.education
    .filter((e) => present(e.institution) || Boolean(drop(`Education at "${e.institution}"`)))
    .map((e) => ({
      ...e,
      field: keep(e.field, "Field of study"),
      startDate: date(e.startDate),
      endDate: date(e.endDate),
      gpa: e.gpa !== null && facts.unsupportedNumbers(String(e.gpa)).length > 0 ? null : e.gpa,
      description: prose(e.description, e.degree || e.institution),
    }))

  const projects = data.projects
    .filter((p) => present(p.name) || Boolean(drop(`Project "${p.name}"`)))
    .map((p) => ({
      ...p,
      description: prose(p.description, p.name),
      url: address(p.url, "Link"),
      technologies: p.technologies.filter(knows),
      highlights: lines(p.highlights, p.name),
    }))

  const certifications = data.certifications
    .filter((c) => present(c.name) || Boolean(drop(`Certification "${c.name}"`)))
    .map((c) => ({ ...c, issuer: present(c.issuer) ? c.issuer : "", date: date(c.date), url: address(c.url, "Link") }))

  return {
    profile: {
      ...data,
      firstName: keep(data.firstName, "First name"),
      lastName: keep(data.lastName, "Last name"),
      email,
      phone,
      location: data.location.split(",").map((p) => p.trim()).filter((p) => p && present(p)).join(", "),
      summary,
      linkedinUrl: address(data.linkedinUrl, "LinkedIn link"),
      githubUrl: address(data.githubUrl, "GitHub link"),
      portfolioUrl: address(data.portfolioUrl, "Website"),
      skills,
      experiences,
      education,
      projects,
      certifications,
    },
    removed,
  }
}
