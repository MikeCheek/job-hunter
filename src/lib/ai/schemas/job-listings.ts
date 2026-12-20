import { z } from "zod"

const nullableString = z.string().nullable().optional().transform((v) => v ?? "")

const coercedStringArray = z.preprocess((v) => {
  if (Array.isArray(v)) return v.map((item) => String(item)).filter(Boolean)
  if (typeof v === "string" && v.trim()) return [v.trim()]
  return []
}, z.array(z.string()))

const listingSchema = z.object({
  title: nullableString,
  company: nullableString,
  location: nullableString,
  url: nullableString,
})

export const jobListingsSchema = z.object({
  companyName: nullableString,
  listings: z.array(listingSchema).default([]),
  notes: coercedStringArray, // anything odd the AI noticed worth surfacing (e.g. "page appears to require JS")
})

export type JobListingsResult = z.infer<typeof jobListingsSchema>
