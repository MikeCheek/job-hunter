// Known non-JSON preambles some models prepend before (or instead of)
// real content — particularly relevant when a router (like
// openrouter/free) can select any available free model, including ones
// not really suited for structured-output tasks (safety/moderation
// classifiers being the main case seen in practice, which respond with
// something like "User Safety: safe\nBot Safety: safe" and nothing else).
const KNOWN_PREAMBLE_LINES = /^(user safety|bot safety|bot response)\s*:.*$/gim

export class AiJsonExtractionError extends Error {
  constructor(rawResponse: string) {
    const preview = rawResponse.trim().slice(0, 200)
    super(
      `AI response didn't contain any recognizable JSON — this usually means an unsuitable model was selected (e.g. a safety/moderation classifier rather than a real chat model), not a syntax problem. Response started with: "${preview}"`
    )
    this.name = "AiJsonExtractionError"
  }
}

// Reasoning models may write their thinking before the answer. It can contain
// braces or draft JSON, which would be mistaken for the answer. The opening
// tag is sometimes part of the prompt, leaving only the closing one.
export function stripReasoning(text: string): string {
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^[\s\S]*<\/think>/i, "")
    .trim()
}

// Extracts a JSON object/array from a raw AI text response — handles
// markdown code fences, known non-JSON preamble lines, and falls back to
// finding the first {...} or [...] block in the text. Throws a clear,
// diagnostic error (rather than letting a bare JSON.parse fail
// cryptically later) if nothing resembling JSON can be found at all.
export function extractJsonFromAiResponse(text: string): string {
  const withoutPreamble = stripReasoning(text).replace(KNOWN_PREAMBLE_LINES, "").trim()

  const codeBlockMatch = withoutPreamble.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/)
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim()
  }

  const objectMatch = withoutPreamble.match(/\{[\s\S]*\}/)
  if (objectMatch) {
    return objectMatch[0]
  }

  const arrayMatch = withoutPreamble.match(/\[[\s\S]*\]/)
  if (arrayMatch) {
    return arrayMatch[0]
  }

  throw new AiJsonExtractionError(text)
}
