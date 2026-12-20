// Process-wide throttling for AI calls. The app runs as a single Node
// process, so state is shared by every request and background task: two
// searches plus a CV generation at once can no longer fire a burst of
// parallel requests and trip OpenRouter's free-tier limits. It lives on
// globalThis because Next.js can load this module once per route bundle, and
// each copy would otherwise have its own limits.

import { LOCAL_AI_PROVIDER } from "./providers/local-ai-lab"

type Release = () => void

class Semaphore {
  private active = 0
  private queue: Array<() => void> = []

  constructor(private readonly max: number) {}

  async acquire(): Promise<Release> {
    if (this.active >= this.max) {
      // Whoever releases hands its slot over, so `active` already counts this
      // caller and nobody arriving in between can take it.
      await new Promise<void>((resolve) => this.queue.push(resolve))
    } else {
      this.active++
    }
    let released = false
    return () => {
      if (released) return
      released = true
      const next = this.queue.shift()
      if (next) next()
      else this.active--
    }
  }
}

// Sliding-window limiter: at most `limit` starts per `windowMs`.
class RateWindow {
  private starts: number[] = []

  constructor(private readonly limit: number, private readonly windowMs: number) {}

  async wait(): Promise<void> {
    for (;;) {
      const now = Date.now()
      this.starts = this.starts.filter((t) => now - t < this.windowMs)
      if (this.starts.length < this.limit) {
        this.starts.push(now)
        return
      }
      const waitMs = this.windowMs - (now - this.starts[0]) + 50
      await new Promise((resolve) => setTimeout(resolve, waitMs))
    }
  }
}

interface LimiterState {
  concurrency: Record<string, Semaphore>
  freeTierWindow: RateWindow
}

const shared = globalThis as typeof globalThis & { __jobFinderAiLimits?: LimiterState }

// OpenRouter: a couple of requests in flight at most. Ollama: one — a local
// model on one GPU just queues internally anyway, and parallel requests
// mostly multiply memory use. Local AI Lab: one, because parallel requests
// share a single context window and make each other fail when it fills up.
const { concurrency, freeTierWindow } = (shared.__jobFinderAiLimits ??= {
  concurrency: {
    openrouter: new Semaphore(2),
    ollama: new Semaphore(1),
    [LOCAL_AI_PROVIDER]: new Semaphore(1),
  },
  // OpenRouter free models allow 20 requests/minute; stay a little under.
  freeTierWindow: new RateWindow(18, 60_000),
})

export async function withAiLimits<T>(
  provider: string,
  isFreeModel: boolean,
  fn: () => Promise<T>
): Promise<T> {
  const semaphore = concurrency[provider] ?? concurrency.openrouter
  const release = await semaphore.acquire()
  try {
    if (provider === "openrouter" && isFreeModel) await freeTierWindow.wait()
    return await fn()
  } finally {
    release()
  }
}
