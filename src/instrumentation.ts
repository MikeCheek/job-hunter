// Runs once when the Next.js server process starts (see
// https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation).
//
// This exists specifically because of an incident where a worker-thread
// resolution failure inside the OCR pipeline (tesseract.js) surfaced as a
// process-level `uncaughtException` and killed the entire server — not just
// the one request that triggered it. A single feature failing should never
// be able to take down every other in-flight request. This doesn't fix the
// underlying bug (that's fixed separately); it's a backstop so the same
// class of failure can't do that kind of damage again, from any code path.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    process.on("uncaughtException", (err) => {
      console.error("[uncaughtException] server kept alive:", err)
    })
    process.on("unhandledRejection", (reason) => {
      console.error("[unhandledRejection] server kept alive:", reason)
    })

    // Any ResearchTask still marked "running" at this exact moment was
    // interrupted by whatever just caused this restart (deploy, crash,
    // manual restart) — the process that was working on it no longer
    // exists, so it would otherwise stay stuck forever with no way to
    // cancel it (nothing left alive to observe a cancel request).
    try {
      const { reconcileOnStartup } = await import("@/lib/services/research-task")
      await reconcileOnStartup()
    } catch (err) {
      console.error("[instrumentation] Failed to reconcile research tasks on startup:", err)
    }
  }
}
