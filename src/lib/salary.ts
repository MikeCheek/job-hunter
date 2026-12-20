// Salary parsing, checking and display, shared by the scrapers, the AI
// extraction, the API and the UI. A salary is only kept when its amount,
// currency and period make sense together: a missing salary is better than a
// wrong one.

export type SalaryPeriod = "hour" | "day" | "month" | "year"

export interface Salary {
  min: number | null
  max: number | null
  currency: string | null
  period: SalaryPeriod
}

export interface SalaryFields {
  salaryMin?: number | null
  salaryMax?: number | null
  currency?: string | null
  salaryPeriod?: string | null
}

// What counts as a believable amount for each period.
const PLAUSIBLE: Record<SalaryPeriod, [number, number]> = {
  hour: [3, 1_000],
  day: [30, 5_000],
  month: [300, 60_000],
  year: [8_000, 3_000_000],
}
const PER_YEAR: Record<SalaryPeriod, number> = { hour: 2080, day: 220, month: 12, year: 1 }

// "50,000", "50.000", "50 000", "50'000", "52.5k" → a number.
export function parseAmount(raw: string): number | null {
  const text = raw.trim().toLowerCase()
  const thousands = /\d\s?k\b/.test(text)
  let digits = text.replace(/[^\d.,'’\s]/g, "").trim()
  if (/^\d{1,3}(?:[.,'’\s]\d{3})+(?:[.,]\d{1,2})?$/.test(digits)) {
    const decimals = digits.match(/[.,](\d{1,2})$/)?.[1]
    if (decimals) digits = digits.slice(0, -decimals.length - 1)
    digits = digits.replace(/\D/g, "") + (decimals ? `.${decimals}` : "")
  } else if (/^\d+(?:[.,]\d{1,2})?$/.test(digits)) {
    digits = digits.replace(",", ".")
  } else {
    return null
  }
  const value = parseFloat(digits)
  return Number.isFinite(value) ? value * (thousands ? 1000 : 1) : null
}

export function normalizeCurrency(value: string | null | undefined): string | null {
  const v = (value || "").trim().toUpperCase()
  const symbols: Record<string, string> = {
    "€": "EUR", EURO: "EUR", EUROS: "EUR", $: "USD", US$: "USD", "£": "GBP",
    C$: "CAD", CA$: "CAD", A$: "AUD", AU$: "AUD",
  }
  if (symbols[v]) return symbols[v]
  return /^[A-Z]{3}$/.test(v) ? v : null
}

export function normalizePeriod(value: unknown): SalaryPeriod | null {
  const v = typeof value === "string" ? value.toLowerCase() : ""
  if (/hour|\bhr\b/.test(v)) return "hour"
  if (/month/.test(v)) return "month"
  if (/year|annu/.test(v)) return "year"
  if (/day|daily/.test(v)) return "day"
  return null
}

// Returns null when the figures can't be a salary.
export function normalizeSalary(input: {
  min?: number | null
  max?: number | null
  currency?: string | null
  period?: unknown
}): Salary | null {
  const min = input.min && input.min > 0 ? input.min : null
  const max = input.max && input.max > 0 ? input.max : null
  const reference = min ?? max
  if (reference === null) return null
  if (min !== null && max !== null && max < min) return null

  let period = normalizePeriod(input.period)
  // Five-digit amounts are yearly even when an hour or a month is mentioned
  // nearby; smaller ones mean nothing without a period.
  if (reference >= 10_000 && (period === null || period === "hour" || period === "day")) period = "year"
  if (period === null) return null

  const [low, high] = PLAUSIBLE[period]
  if ([min, max].some((v) => v !== null && (v < low || v > high))) return null
  return {
    min: min === null ? null : Math.round(min),
    max: max === null ? null : Math.round(max),
    currency: normalizeCurrency(input.currency),
    period,
  }
}

const NUM = String.raw`(?:\d{1,3}(?:[.,'’\u00a0 ]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d])`
const CUR = String.raw`(?:(?:CA|AU|US|C|A)?\$|€|£|\b(?:EUR|USD|GBP|CHF|CAD|AUD|euros?)\b)`
const RANGE = new RegExp(
  String.raw`(${CUR})?\s?(${NUM})\s?(k\b)?\s?(${CUR})?(?:\s*[-–—/]\s*|\s+(?:to|and|ai?|e|bis|à)\s+)(${CUR})?\s?(${NUM})\s?(k\b)?\s?(${CUR})?`,
  "gi"
)
const SINGLE = new RegExp(String.raw`(${CUR})\s?(${NUM})\s?(k\b)?|(${NUM})\s?(k\b)?\s?(${CUR})`, "gi")

const PERIOD_WORDS: Array<[SalaryPeriod, RegExp]> = [
  ["hour", /\b(?:hour|hourly|hr|ora|orari[ao]|stunde|heure)\b|\/\s?h\b/i],
  ["month", /\b(?:month|monthly|mese|mensil[ei]|monat|monatlich|mois)\b/i],
  ["day", /\b(?:day|daily|giorno|giornalier[ao]|tag|jour)\b/i],
  ["year", /\b(?:year|yearly|annum|annual|annually|anno|annu[aoi]|annue|ral|jahr|jährlich|par an)\b|\bp\.\s?a\./i],
]
const MILLIONS = /^\s?(?:m|mln|mio|million|milion|mrd|bn|billion|miliard)/i
const NOT_PAY = /budget|bonus|allowance|welfare|benefit|equity|stock|revenue|fatturato|turnover|funding|raised|discount|voucher|reimburs|rimbors/i
const PAY = /salary|compensation|\bpay\b|\bral\b|stipendio|retribuzione|gehalt|salaire|wage|\brate\b/i

function firstPeriod(text: string): SalaryPeriod | null {
  let best: { period: SalaryPeriod; at: number } | null = null
  for (const [period, re] of PERIOD_WORDS) {
    const at = text.search(re)
    if (at >= 0 && (!best || at < best.at)) best = { period, at }
  }
  return best?.period ?? null
}

function around(text: string, start: number, end: number) {
  const before = text.slice(Math.max(0, start - 45), start).split(/[\n;]|[.!?]\s/).pop() ?? ""
  const after = text.slice(end, end + 35).split(/[\n;]|[.!?]\s/)[0]
  return { before, after }
}

// Finds the salary stated in a job posting.
export function parseSalary(text: string): Salary | null {
  for (const m of text.matchAll(RANGE)) {
    const { before, after } = around(text, m.index, m.index + m[0].length)
    const currency = m[1] || m[4] || m[5] || m[8] || (/\bral\b/i.test(before) ? "EUR" : null)
    if (!currency || MILLIONS.test(after) || NOT_PAY.test(before)) continue
    // "50-60k" means 50k-60k.
    const max = parseAmount(m[6] + (m[7] || ""))
    let min = parseAmount(m[2] + (m[3] || ""))
    if (min !== null && m[7] && !m[3] && min < 1000) min *= 1000
    const salary = normalizeSalary({ min, max, currency, period: firstPeriod(after) ?? firstPeriod(before) })
    if (salary) return salary
  }
  for (const m of text.matchAll(SINGLE)) {
    const { before, after } = around(text, m.index, m.index + m[0].length)
    if (MILLIONS.test(after) || NOT_PAY.test(before) || NOT_PAY.test(after.slice(0, 15))) continue
    const period = firstPeriod(after) ?? firstPeriod(before)
    if (!period && !PAY.test(before)) continue
    const amount = parseAmount((m[2] ?? m[4]) + (m[3] || m[5] || ""))
    const upTo = /\b(?:up to|fino a|max(?:imum)?|bis zu|jusqu'à)\s*$/i.test(before)
    const from = /\b(?:from|starting at|at least|not less than|over|da|a partire da|almeno|non inferiore a|oltre|ab|min(?:imum)?)\s*$/i.test(before) || /^\s?\+/.test(after)
    const salary = normalizeSalary({
      min: upTo ? null : amount,
      max: from ? null : amount,
      currency: m[1] || m[6],
      period,
    })
    if (salary) return salary
  }
  return null
}

// True when the text contains this amount in any notation. Used to reject
// salaries an AI model made up.
export function mentionsAmount(text: string, amount: number): boolean {
  for (const m of text.matchAll(new RegExp(String.raw`(${NUM})\s?(k\b)?`, "gi"))) {
    const value = parseAmount(m[1] + (m[2] || ""))
    if (value === null) continue
    if (Math.abs(value - amount) < 1) return true
    // The first half of "50-60k".
    if (value < 1000 && Math.abs(value * 1000 - amount) < 1) return true
  }
  return false
}

export function annualSalary(job: SalaryFields): number | null {
  const values = [job.salaryMin, job.salaryMax].filter((v): v is number => Boolean(v))
  if (values.length === 0) return null
  const period = normalizePeriod(job.salaryPeriod) ?? "year"
  return (values.reduce((a, b) => a + b, 0) / values.length) * PER_YEAR[period]
}

export function formatSalary(job: SalaryFields): string | null {
  const { salaryMin: min, salaryMax: max } = job
  if (!min && !max) return null
  const currency = normalizeCurrency(job.currency)
  const fmt = (n: number) => {
    const digits = { maximumFractionDigits: 0 }
    try {
      return currency ? n.toLocaleString("en-US", { style: "currency", currency, ...digits }) : n.toLocaleString("en-US", digits)
    } catch {
      return `${n.toLocaleString("en-US", digits)} ${currency}`
    }
  }
  const amount =
    min && max ? (min === max ? fmt(min) : `${fmt(min)} – ${fmt(max)}`) : min ? `From ${fmt(min)}` : `Up to ${fmt(max!)}`
  return `${amount} / ${normalizePeriod(job.salaryPeriod) ?? "year"}`
}
