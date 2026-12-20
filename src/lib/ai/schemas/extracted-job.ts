import { z } from "zod"
import { coercedAmount } from "./salary-fields"

const nullableString = z.string().nullable().optional().transform((v) => v ?? "")

// LLMs frequently return numbers/booleans as strings (or omit them
// entirely) despite instructions — a strict z.number()/z.boolean() would
// reject the whole response over one stray "50000" or "true" string,
// silently discarding an otherwise-good extraction. Coerce leniently
// instead of failing the entire parse over minor type mismatches.
const coercedBoolean = z.preprocess((v) => {
  if (typeof v === "boolean") return v
  if (typeof v === "string") return /^(true|yes|1)$/i.test(v.trim())
  if (typeof v === "number") return v !== 0
  return false
}, z.boolean())

const coercedStringArray = z.preprocess((v) => {
  if (Array.isArray(v)) return v.map((item) => String(item)).filter(Boolean)
  if (typeof v === "string" && v.trim()) return [v.trim()]
  return []
}, z.array(z.string()))

export const extractedJobSchema = z.object({
  title: nullableString,
  company: nullableString,
  location: nullableString,
  description: nullableString,
  requirements: coercedStringArray,
  responsibilities: coercedStringArray,
  salaryMin: coercedAmount,
  salaryMax: coercedAmount,
  salaryPeriod: nullableString,
  currency: nullableString,
  jobType: nullableString,
  seniorityLevel: nullableString,
  remote: coercedBoolean,
  originalLanguage: nullableString,
  originalDescription: nullableString,
})

export type ExtractedJob = z.infer<typeof extractedJobSchema>
