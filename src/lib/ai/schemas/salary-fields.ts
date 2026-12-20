import { z } from "zod"
import { mentionsAmount, normalizePeriod, normalizeSalary, parseAmount, parseSalary } from "@/lib/salary"

// "50.000" and "€50k" are fifty thousand, not fifty.
export const coercedAmount = z.preprocess((v) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null
  return typeof v === "string" ? parseAmount(v) : null
}, z.number().nullable())

// The salary of a posting an AI model has read. Models get the period and the
// zeros wrong too often ("€30 per hour" → 3000 a month), so the text itself is
// parsed first, and the model's figures count only if the page states them.
export function checkedSalary(
  extracted: { salaryMin: number | null; salaryMax: number | null; currency: string; salaryPeriod: string },
  pageText: string
) {
  const { salaryMin: min, salaryMax: max, currency } = extracted
  // Nobody pays 50,000 a month, but models say so.
  const yearly = normalizePeriod(extracted.salaryPeriod) === "month" && (min ?? max ?? 0) >= 15_000
  const fromAi = normalizeSalary({ min, max, currency, period: yearly ? "year" : extracted.salaryPeriod })
  const stated = fromAi && [fromAi.min, fromAi.max].every((v) => v === null || mentionsAmount(pageText, v))
  const salary = parseSalary(pageText) ?? (stated ? fromAi : null)
  return salary
    ? {
        salaryMin: salary.min ?? undefined,
        salaryMax: salary.max ?? undefined,
        currency: salary.currency ?? undefined,
        salaryPeriod: salary.period,
      }
    : {}
}
