// Checks that what an AI model writes about the candidate is backed by the
// candidate's own data. Models, small ones above all, invent figures and tools
// to make a CV sound better; that must never reach a real application.
//
// It catches figures and named technologies. It can't judge whether a vague
// claim ("improved reliability") is true, so the result still needs reading.

const NUMBER_WORDS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]

function numberValues(text: string): string[] {
  const values: string[] = []
  for (const m of text.matchAll(/\b(two|three|four|five|six|seven|eight|nine|ten)\+?\s+(?:years|percent)\b/gi)) {
    values.push(String(NUMBER_WORDS.indexOf(m[1].toLowerCase()) + 2))
  }
  // Digits that belong to a name (S3, p95, HTML5) aren't figures.
  for (const m of text.matchAll(/(?<![\p{L}\d.,])(\d{1,3}(?:[.,’' ]\d{3})+|\d+)([.,]\d{1,2})?(?!\d)\s?(k\b|m\b|million|thousand)?/giu)) {
    let value = parseFloat(m[1].replace(/\D/g, "") + (m[2] ? m[2].replace(",", ".") : ""))
    const unit = m[3]?.toLowerCase()
    if (unit === "k" || unit === "thousand") value *= 1_000
    else if (unit) value *= 1_000_000
    values.push(String(value))
  }
  return values
}

const squash = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}+#]/gu, "")

function tokenSet(text: string): Set<string> {
  const words = text.split(/[\s,;:()[\]{}"“”/|&]+/).map(squash).filter(Boolean)
  const tokens = new Set(words)
  // "Power BI" also supports "PowerBI".
  for (let i = 0; i + 1 < words.length; i++) tokens.add(words[i] + words[i + 1])
  return tokens
}

export class Facts {
  private numbers: Set<string>
  private tokens: Set<string>
  private text: string

  constructor(source: string) {
    this.text = source.toLowerCase()
    this.numbers = new Set(numberValues(source))
    this.tokens = tokenSet(source)
  }

  unsupportedNumbers(claim: string): string[] {
    return numberValues(claim).filter((n) => !this.numbers.has(n))
  }

  hasTerm(term: string): boolean {
    const t = squash(term)
    if (!t) return true
    const forms = [t, `${t}s`, `${t}js`, t.replace(/(?<=..)s$/, ""), t.replace(/(?<=..)js$/, "")]
    if (forms.some((form) => this.tokens.has(form))) return true
    // "SQL" is supported by "PostgreSQL", "Python" by "Python3" — but "Java"
    // isn't by "JavaScript".
    return (
      t.length >= 3 && [...this.tokens].some((s) => s.endsWith(t) || (s.startsWith(t) && /^\d+$/.test(s.slice(t.length))))
    )
  }

  // Finds a phrase as a whole ("R" isn't found in "React").
  hasPhrase(phrase: string): boolean {
    const p = phrase.trim().toLowerCase()
    if (!p) return false
    const escaped = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}+#])`, "u").test(this.text)) return true
    // Text taken from a PDF can have words split or joined.
    const compact = squash(p)
    return compact.length >= 5 && squash(this.text).includes(compact)
  }
}

// Words written like a technology: AWS, GraphQL, CI/CD, Node.js, C#, HTML5.
function technicalTerms(text: string): string[] {
  return (text.match(/[\p{L}][\p{L}\p{N}+#.\-/]*/gu) ?? [])
    .flatMap((word) => word.split("/"))
    .map((word) => word.replace(/[.\-]+$/, ""))
    .filter((word) => (word.match(/\p{Lu}/gu) ?? []).length >= 2 || /[\d+#]/.test(word) || /\p{L}\.\p{L}{2}/u.test(word))
}

// Capitalized words from inside a sentence: "Docker", "Terraform".
function properNouns(text: string): string[] {
  const inner = text.match(/(?<=[\p{Ll},]\s)\p{Lu}\p{Ll}+/gu) ?? []
  const words = text.split(/\s+/).length
  // A language that capitalizes every noun (German) says nothing here.
  return inner.length > 4 && inner.length / words > 0.25 ? [] : inner
}

const GENERIC = new Set(["it", "ict", "cv", "ui", "ux", "hr", "kpi", "kpis", "roi", "api", "apis", "r&d", "eu", "uk", "us", "usa", "llc", "phd", "msc", "bsc"])

export interface ClaimContext {
  // Where this claim's figures must come from.
  numbers: Facts
  // Where the tools and names it mentions must come from.
  terms: Facts
  // The posting, whose tools a model is tempted to claim for the candidate.
  job?: Facts
  // Names that are fine to mention: the company, its city, the job title.
  allowed?: Facts
}

export function findUnsupported(claim: string, context: ClaimContext): string[] {
  const numbers = context.numbers.unsupportedNumbers(claim)
  const allowed = (term: string) =>
    GENERIC.has(term.toLowerCase()) || context.terms.hasTerm(term) || Boolean(context.allowed?.hasTerm(term))
  const terms = technicalTerms(claim).filter((t) => !allowed(t))
  const borrowed = context.job ? properNouns(claim).filter((t) => !allowed(t) && context.job!.hasTerm(t)) : []
  return [...new Set([...numbers, ...terms, ...borrowed])]
}

export function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+(?=[\p{Lu}\d"“])/u).map((s) => s.trim()).filter(Boolean)
}

// Words any CV uses to phrase something; they state no fact by themselves.
const PHRASING = new Set(
  (
    "with from that this these those into onto over under while where which when their them they have been were also more most than then both each such other across " +
    "about through within between using used uses work worked works working build built builds building develop developed develops developing development design designed designs designing " +
    "implement implemented implements implementing implementation create created creates creating write wrote written maintain maintained maintains maintaining manage managed manages managing " +
    "improve improved improves improving improvement optimize optimized optimizes optimizing optimization reduce reduced reduces reducing reduction increase increased increases increasing " +
    "experience experienced experiences skill skills skilled year years including include includes included based apply applied applying background proven track record focus focused focusing " +
    "specialize specialized specializing hands-on strong solid expertise knowledge proficient proficiency role roles position relevant related various several successfully personal " +
    "responsible worked demonstrate demonstrating demonstrated ability able deliver delivered delivering provide provided providing make made making help helped helping well will would " +
    "myself your yours apply application applying team company join contribute align aligns aligned directly closely need needs requirements requirement bring like look looking forward opportunity " +
    "thank time considering consideration discuss welcome currently recently previously believe match matches fits suited key part area areas high low better"
  ).split(" ")
)

const contentWords = (text: string) =>
  (text.toLowerCase().match(/\p{L}[\p{L}-]{3,}/gu) ?? []).filter((word) => !PHRASING.has(word))

// "payment" and "payments", "tuning" and "tuned": the same beginning.
function sameRoot(a: string, b: string): boolean {
  const needed = Math.max(4, Math.ceil(Math.max(a.length, b.length) * 0.55))
  return a.length >= needed && b.length >= needed && a.slice(0, needed) === b.slice(0, needed)
}

// What share of the claim's meaningful words the source also uses: 1 = all.
export function wordingSupport(claim: string, source: string): number {
  const words = [...new Set(contentWords(claim))]
  if (words.length === 0) return 1
  const known = [...new Set(source.toLowerCase().match(/\p{L}{3,}/gu) ?? [])]
  return words.filter((word) => known.some((k) => k === word || sameRoot(k, word))).length / words.length
}

// Cuts endings such as ", ensuring scalability and reliability" when nothing in
// the source speaks of them.
export function cutPadding(claim: string, source: string): string {
  const parts = claim.split(/,\s+(?=(?:and\s+)?\p{L}+ing\b)/u)
  while (parts.length > 1 && wordingSupport(parts[parts.length - 1], source) < 0.5) parts.pop()
  const kept = parts.join(", ")
  return kept.length < claim.length && /[.!?]$/.test(claim) ? `${kept}.` : kept
}

const FUNCTION_WORDS: Record<string, string> = {
  en: "the and of to in for with is on at by from",
  it: "il la di che per con del della dei gli una nel sono è",
  de: "der die und das mit für von den ein eine ist im",
  fr: "le la les des et une pour avec dans du est sur",
  es: "el la los de y una para con en del las por",
}

// Enough to tell whether two texts are in the same language; null if unsure.
export function languageOf(text: string): string | null {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? []
  const scores = Object.entries(FUNCTION_WORDS)
    .map(([language, list]) => {
      const set = new Set(list.split(" "))
      return { language, hits: words.filter((w) => set.has(w)).length }
    })
    .sort((a, b) => b.hits - a.hits)
  return scores[0].hits >= 2 && scores[0].hits > scores[1].hits ? scores[0].language : null
}
