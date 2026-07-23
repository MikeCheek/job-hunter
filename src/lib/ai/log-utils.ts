const MAX_LOG_CHARS = 100

// Crops a string for logging, noting how much was cut so it's clear this
// isn't the full content — used for both request messages and responses,
// which can otherwise be many thousands of characters each.
export function truncateForLog(text: string, maxChars = MAX_LOG_CHARS): string {
  if (!text) return text
  if (text.length <= maxChars) return text
  return `${text.slice(0, maxChars)}... [${text.length} chars total]`
}

// Returns a copy of a messages array safe to log — same structure, but
// with each message's content cropped.
export function truncateMessagesForLog(
  messages: Array<{ role: string; content: string }>
): Array<{ role: string; content: string }> {
  return messages.map((m) => ({ ...m, content: truncateForLog(m.content) }))
}
