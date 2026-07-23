import { z } from "zod"

const nullableString = z.string().nullable().optional().transform((v) => v ?? "")

// Same lesson learned from job-extraction/job-analysis: LLMs frequently
// return numbers/booleans as strings despite instructions. A strict
// z.number()/z.boolean() rejects the whole profile over one such field.
const coercedNumber = z.preprocess((v) => {
  if (v === null || v === undefined || v === "") return null
  if (typeof v === "number") return Number.isFinite(v) ? v : null
  if (typeof v === "string") {
    const n = parseFloat(v.replace(/[^0-9.]/g, ""))
    return Number.isFinite(n) ? n : null
  }
  return null
}, z.number().nullable())

const coercedBoolean = z.preprocess((v) => {
  if (typeof v === "boolean") return v
  if (typeof v === "string") return /^(true|yes|1)$/i.test(v.trim())
  if (typeof v === "number") return v !== 0
  return false
}, z.boolean())

export const extractedProfileSchema = z.object({
  firstName: nullableString,
  lastName: nullableString,
  email: nullableString,
  phone: nullableString,
  location: nullableString,
  summary: nullableString,
  linkedinUrl: nullableString,
  githubUrl: nullableString,
  portfolioUrl: nullableString,
  skills: z.array(z.object({
    name: z.string().nullable().optional().transform((v) => v ?? ""),
    category: z.string().nullable().optional().transform((v) => v ?? ""),
    proficiency: coercedNumber.transform((v) => (v == null ? null : Math.max(1, Math.min(5, v)))),
  })).default([]),
  experiences: z.array(z.object({
    company: z.string().nullable().optional().transform((v) => v ?? ""),
    position: z.string().nullable().optional().transform((v) => v ?? ""),
    location: z.string().nullable().optional().transform((v) => v ?? ""),
    description: z.string().nullable().optional().transform((v) => v ?? ""),
    startDate: z.string().nullable().optional().transform((v) => v ?? ""),
    endDate: z.string().nullable().optional().transform((v) => v ?? ""),
    current: coercedBoolean,
    achievements: z.array(z.string()).default([]),
  })).default([]),
  education: z.array(z.object({
    institution: z.string().nullable().optional().transform((v) => v ?? ""),
    degree: z.string().nullable().optional().transform((v) => v ?? ""),
    field: z.string().nullable().optional().transform((v) => v ?? ""),
    startDate: z.string().nullable().optional().transform((v) => v ?? ""),
    endDate: z.string().nullable().optional().transform((v) => v ?? ""),
    gpa: coercedNumber,
    description: z.string().nullable().optional().transform((v) => v ?? ""),
  })).default([]),
  projects: z.array(z.object({
    name: z.string().nullable().optional().transform((v) => v ?? ""),
    description: z.string().nullable().optional().transform((v) => v ?? ""),
    url: z.string().nullable().optional().transform((v) => v ?? ""),
    technologies: z.array(z.string()).default([]),
    highlights: z.array(z.string()).default([]),
  })).default([]),
  certifications: z.array(z.object({
    name: z.string().nullable().optional().transform((v) => v ?? ""),
    issuer: z.string().nullable().optional().transform((v) => v ?? ""),
    date: z.string().nullable().optional().transform((v) => v ?? ""),
    url: z.string().nullable().optional().transform((v) => v ?? ""),
  })).default([]),
})

export type ExtractedProfile = z.infer<typeof extractedProfileSchema>
