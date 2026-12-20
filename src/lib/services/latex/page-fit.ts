import type { LatexCompiler } from "./compiler"

const ONE_PAGE = /\b(?:1|one|single)[\s-]*pages?\b|\b(?:una|1)\s+pagina\b/i

export function wantsOnePage(rules: string[]): boolean {
  return rules.some((rule) => ONE_PAGE.test(rule))
}

const MARKER = "% fit-to-page"

// Each step is a little tighter than the one before. (The article class has no
// 9pt option, so below 10pt the text is made smaller with \small.)
const STEPS: Array<{ margin?: number; text?: string; spacing?: number }> = [
  {},
  { margin: 0.75, spacing: 0.6 },
  { margin: 0.6, text: "\\small", spacing: 0.4 },
  { margin: 0.5, text: "\\footnotesize", spacing: 0.25 },
]
export const TIGHTEST = STEPS.length

// Level 0 is the document as it is.
export function tighten(latex: string, level: number): string {
  if (level <= 0) return latex
  const { margin, text, spacing } = STEPS[Math.min(level, TIGHTEST) - 1]
  let out = latex
    .replace(/(\\documentclass\[[^\]]*?)\b1[12]pt/, (_, start: string) => `${start}10pt`)
    .split("\n")
    .filter((line) => !line.includes(MARKER))
    .join("\n")
  if (margin) {
    out = out.replace(/\\geometry\{margin=([\d.]+)in\}/, (all, current) =>
      parseFloat(current) > margin ? `\\geometry{margin=${margin}in}` : all
    )
  }
  if (spacing) {
    // Only the body's gaps: a template's own starred or negative ones hold its
    // header in place.
    out = out.replace(/\\vspace\{(0?\.\d+)in\}/g, (_, gap) => `\\vspace{${(parseFloat(gap) * spacing).toFixed(3)}in}`)
  }
  out = out.replace(/(\\titlespacing\{\\section\}\{0pt\})\{14pt\}\{8pt\}/, (_, start: string) => `${start}{7pt}{3pt}`)
  if (text) out = out.replace("\\begin{document}", () => `\\AtBeginDocument{${text}\\setlength{\\parskip}{2pt}} ${MARKER}\n\\begin{document}`)
  return out
}

export interface FitResult {
  latex: string
  pdf: Buffer
  // null when the pages couldn't be counted.
  pages: number | null
}

// Finds the most readable version of the document that fits on one page. With
// none, returns the original: a smaller font that doesn't help is only harder to
// read. The tightest step is tried right after the first, so that a document
// that can't fit costs two compiles and not five.
export async function fitOnePage(compiler: Pick<LatexCompiler, "compile">, latex: string): Promise<FitResult> {
  const attempt = async (level: number): Promise<FitResult> => {
    const candidate = tighten(latex, level)
    const { pdf, pageCount } = await compiler.compile(candidate)
    return { latex: candidate, pdf, pages: pageCount }
  }
  const tooLong = ({ pages }: FitResult) => pages !== null && pages > 1

  const original = await attempt(0)
  if (!tooLong(original)) return original
  const tightest = await attempt(TIGHTEST)
  if (tooLong(tightest)) return original
  for (let level = 1; level < TIGHTEST; level++) {
    const result = await attempt(level)
    if (!tooLong(result)) return result
  }
  return tightest
}
