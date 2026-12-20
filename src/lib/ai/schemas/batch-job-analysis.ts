import { z } from "zod"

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

const coercedStringArray = z.preprocess((v) => {
  if (Array.isArray(v)) return v.map((item) => String(item)).filter(Boolean)
  if (typeof v === "string" && v.trim()) return [v.trim()]
  return []
}, z.array(z.string()))

const RECOMMENDATIONS = ["Strong Fit", "Good Fit", "Moderate Fit", "Weak Fit", "Poor Fit"] as const

const coercedRecommendation = z.preprocess((v) => {
  if (typeof v !== "string") return "Moderate Fit"
  const normalized = v.trim().toLowerCase()
  const match = RECOMMENDATIONS.find((r) => r.toLowerCase() === normalized)
  if (match) return match
  if (/strong/.test(normalized)) return "Strong Fit"
  if (/good/.test(normalized)) return "Good Fit"
  if (/moderate|fair|average/.test(normalized)) return "Moderate Fit"
  if (/weak/.test(normalized)) return "Weak Fit"
  if (/poor|bad/.test(normalized)) return "Poor Fit"
  return "Moderate Fit"
}, z.enum(RECOMMENDATIONS))

const singleAnalysisSchema = z.object({
  // jobId lets us map each analysis back to the right job — critical for
  // a batched call, since response order isn't something to trust blindly.
  jobId: z.string().nullable().optional().transform((v) => v ?? ""),
  matchScore: coercedNumber.transform((v) => Math.max(0, Math.min(100, v ?? 0))),
  skillMatch: coercedStringArray,
  skillGap: coercedStringArray,
  experienceMatch: coercedBoolean,
  educationMatch: coercedBoolean,
  summary: z.string().nullable().optional().transform((v) => v ?? ""),
  recommendation: coercedRecommendation,
  suggestedCvFocus: coercedStringArray,
  salaryEstimate: z.string().nullable().optional().transform((v) => v ?? undefined),
})

export const batchJobAnalysisSchema = z.object({
  results: z.array(singleAnalysisSchema).default([]),
})

export type BatchJobAnalysisResult = z.infer<typeof batchJobAnalysisSchema>
export type SingleJobAnalysisResult = z.infer<typeof singleAnalysisSchema>
