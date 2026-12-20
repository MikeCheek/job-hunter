// The AI models write plain text; the LaTeX around it is added by code. These
// helpers undo the LaTeX or Markdown a model adds anyway, and escape the rest.

// pdfLaTeX's base fonts can't render emoji and symbol characters.
const UNRENDERABLE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200B}-\u{200D}]/gu

const ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "~": "\\textasciitilde{}",
  "^": "\\textasciicircum{}",
  "≤": "$\\leq$",
  "≥": "$\\geq$",
  "≈": "$\\approx$",
  "−": "-",
  "‑": "-",
}

// For raw text placed in LaTeX (names, descriptions, AI prose), where &, %, #
// or _ would otherwise break the document.
export function escapeLatex(input: unknown): string {
  return String(input ?? "")
    .replace(/[\\~^&%$#_{}≤≥≈−‑]/g, (ch) => ESCAPES[ch] ?? `\\${ch}`)
    .replace(UNRENDERABLE, "")
}

export function toPlainText(value: unknown): string {
  if (typeof value === "number") return String(value)
  if (typeof value !== "string") return ""
  return (
    value
      .replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?|\\item\b/g, " ")
      .replace(/\\href\{[^{}]*\}\{([^{}]*)\}/g, "$1")
      .replace(/\\(?:textbf|textit|emph|underline|texttt|url|text)\{([^{}]*)\}/g, "$1")
      .replace(/\\([&%$#_{}])/g, "$1")
      .replace(/\\\\(?:\[[^\]]*\])?|\\n(?![a-z])/g, " ")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/^\s*[-•*]\s+/, "")
      .replace(/\s+/g, " ")
      .trim()
  )
}

// Models return a single string where a list was asked for, and the reverse.
export function toTextList(value: unknown): string[] {
  const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(/\n|\\item\b/) : []
  return items.map(toPlainText).filter(Boolean)
}
