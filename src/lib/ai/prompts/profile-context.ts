import type { FullProfile } from "@/types"

const MAX_TEXT = 400

function clip(text: string | null | undefined, max = MAX_TEXT): string {
  const t = (text || "").replace(/\s+/g, " ").trim()
  return t.length > max ? `${t.slice(0, max)}…` : t
}

function yearMonth(date: Date | string | null | undefined): string {
  if (!date) return ""
  const d = new Date(date)
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 7)
}

// Compact, human-readable candidate summary shared by every analysis
// prompt. Replaces JSON.stringify of raw DB rows, which sent internal ids
// and entire GitHub READMEs (easily tens of thousands of tokens — enough to
// overflow a local Ollama context) — and, in one prompt, sent no skills or
// experience at all ("[object Object]" / a misspelled field name).
export function formatProfileForPrompt(profile: FullProfile): string {
  const skills = profile.skills.map((s) => s.name).join(", ") || "N/A"

  const experience =
    profile.experiences
      .map((e) => {
        const dates = `${yearMonth(e.startDate)} – ${e.current ? "present" : yearMonth(e.endDate) || "?"}`
        const achievements = e.achievements.length > 0 ? ` Achievements: ${e.achievements.map((a) => clip(a, 150)).join("; ")}` : ""
        return `  - ${e.position} at ${e.company} (${dates}): ${clip(e.description)}${achievements}`
      })
      .join("\n") || "  N/A"

  const education =
    profile.education
      .map((e) => `  - ${e.degree}${e.field ? ` in ${e.field}` : ""}, ${e.institution} (${yearMonth(e.startDate)} – ${yearMonth(e.endDate) || "?"})`)
      .join("\n") || "  N/A"

  const projects =
    profile.projects
      .map((p) => {
        const tech = p.technologies.length > 0 ? ` [${p.technologies.join(", ")}]` : ""
        return `  - ${p.name}${tech}: ${clip(p.description, 250)}`
      })
      .join("\n") || "  N/A"

  const certifications = profile.certifications.map((c) => c.name).join(", ") || "N/A"

  return [
    `- Name: ${profile.name}`,
    profile.location ? `- Location: ${profile.location}` : null,
    profile.summary ? `- Summary: ${clip(profile.summary, 600)}` : null,
    `- Skills: ${skills}`,
    `- Experience:\n${experience}`,
    `- Education:\n${education}`,
    `- Projects:\n${projects}`,
    `- Certifications: ${certifications}`,
  ]
    .filter(Boolean)
    .join("\n")
}
