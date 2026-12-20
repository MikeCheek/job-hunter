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
    // Once SECRETS_KEY is configured, encrypt any tokens that were saved in
    // plain text before it was set.
    if (process.env.SECRETS_KEY) {
      try {
        const { db } = await import("@/lib/db")
        const { encryptSecret, isEncrypted } = await import("@/lib/secrets")
        const all = await db.userSettings.findMany({ select: { id: true, githubToken: true, kaggleKey: true, adzunaAppKey: true } })
        for (const row of all) {
          const data: { githubToken?: string; kaggleKey?: string; adzunaAppKey?: string } = {}
          if (row.githubToken && !isEncrypted(row.githubToken)) data.githubToken = encryptSecret(row.githubToken)
          if (row.kaggleKey && !isEncrypted(row.kaggleKey)) data.kaggleKey = encryptSecret(row.kaggleKey)
          if (row.adzunaAppKey && !isEncrypted(row.adzunaAppKey)) data.adzunaAppKey = encryptSecret(row.adzunaAppKey)
          if (Object.keys(data).length > 0) await db.userSettings.update({ where: { id: row.id }, data })
        }
      } catch (err) {
        console.error("[instrumentation] Failed to encrypt stored secrets:", err)
      }
    }

    try {
      const { reconcileOnStartup } = await import("@/lib/services/research-task")
      await reconcileOnStartup()
    } catch (err) {
      console.error("[instrumentation] Failed to reconcile research tasks on startup:", err)
    }

    try {
      const { startAlertScheduler } = await import("@/lib/services/search-alerts")
      startAlertScheduler()
    } catch (err) {
      console.error("[instrumentation] Failed to start the job alerts:", err)
    }
  }
}
