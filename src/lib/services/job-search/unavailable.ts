// The source won't answer the rest of a search either, whatever is asked: no
// key, blocked, or asked too much.
export class SourceUnavailableError extends Error {
  constructor(
    message: string,
    // Waiting a while can help.
    readonly limited = false
  ) {
    super(message)
  }
}
