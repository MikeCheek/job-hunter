import { z } from "zod"

const nullableString = z.string().nullable().optional().transform((v) => v ?? "")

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

export const searchQuerySchema = z.object({
  keywords: coercedStringArray,
  locations: coercedStringArray,
  seniorityLevel: nullableString,
  jobType: nullableString,
  remote: coercedBoolean,
})

export type SearchQuery = z.infer<typeof searchQuerySchema>
