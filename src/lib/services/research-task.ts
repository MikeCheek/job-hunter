import { db } from "@/lib/db"
import { AiService } from "@/lib/ai"
import { JobSearchService } from "@/lib/services/job-search"
import { enrichJobDescription, isDescriptionThin } from "@/lib/services/job-enrichment"

// If a task is still marked "running" but hasn't heartbeated in this long,
// the process that was supposed to be working on it is almost certainly
// dead (container restart, crash, etc.) — cancelRequested will never be
// observed by a process that no longer exists, so the task would
// otherwise stay stuck in "running" forever with no way to actually stop
// it. Generous on purpose: legitimate slow phases (a single LinkedIn
// fetch can take up to 15s, an AI call can take longer) shouldn't be
// mistaken for a dead task.
const STALE_THRESHOLD_MS = 2 * 60 * 1000

export function isTaskStale(task: { status: string; lastHeartbeat: Date }): boolean {
  return task.status === "running" && Date.now() - task.lastHeartbeat.getTime() > STALE_THRESHOLD_MS
}

// Call once when the server process starts. Any task still marked
// "running" at that exact moment is orphaned with certainty — this app
// runs as a single instance, so there's no other process that could
// legitimately still be working on it. No need to wait for the heartbeat
// threshold to elapse in this specific case; we already know for sure.
export async function reconcileOnStartup(): Promise<void> {
  const orphaned = await db.researchTask.findMany({
    where: { status: "running" },
    select: { id: true },
  })
  if (orphaned.length === 0) return

  await db.researchTask.updateMany({
    where: { id: { in: orphaned.map((t) => t.id) } },
    data: {
      status: "failed",
      error: "This task was interrupted by a server restart and was marked failed automatically.",
    },
  })
  console.warn(`[research-task] Marked ${orphaned.length} task(s) as failed on startup (interrupted by restart):`, orphaned.map((t) => t.id))
}

// Finds any "running" tasks whose heartbeat is stale and marks them
// failed, explaining why. Call this before returning task data to the
// frontend (list, single-task, and cancel routes) so orphaned tasks get
// resolved as soon as anything actually looks at them, rather than
// sitting stuck indefinitely.
export async function reconcileStaleTasks(): Promise<void> {
  const cutoff = new Date(Date.now() - STALE_THRESHOLD_MS)
  const stale = await db.researchTask.findMany({
    where: { status: "running", lastHeartbeat: { lt: cutoff } },
    select: { id: true },
  })
  if (stale.length === 0) return

  await db.researchTask.updateMany({
    where: { id: { in: stale.map((t) => t.id) } },
    data: {
      status: "failed",
      error: "This task stopped making progress (likely the server restarted while it was running) and was marked failed automatically.",
    },
  })
  console.warn(`[research-task] Marked ${stale.length} stale task(s) as failed:`, stale.map((t) => t.id))
}

async function heartbeat(taskId: string, extra: Record<string, any> = {}): Promise<void> {
  await db.researchTask.update({ where: { id: taskId }, data: { ...extra, lastHeartbeat: new Date() } })
}

export interface ResearchTaskParams {
  keywords: string[]
  locations: string[]
  sources: string[]
  autoFetchDetails: boolean
  autoAnalyze: boolean
}

async function isCancelled(taskId: string): Promise<boolean> {
  const task = await db.researchTask.findUnique({ where: { id: taskId }, select: { cancelRequested: true } })
  return task?.cancelRequested ?? true // treat a deleted task as cancelled
}

// The actual work — deliberately NOT awaited by the route handler that
// calls it, so it keeps running on the server after the HTTP response is
// already sent. This process stays alive as a long-running Node server
// (not a serverless function that gets torn down after responding), so
// this genuinely continues regardless of whether the browser tab that
// started it is still open.
export async function runResearchTask(taskId: string, params: ResearchTaskParams): Promise<void> {
  try {
    const searchService = new JobSearchService()
    const allResults: any[] = []
    const sourceErrors: Record<string, string> = {}

    const locationList = params.locations.length > 0 ? params.locations : [""]

    for (const keyword of params.keywords) {
      if (await isCancelled(taskId)) {
        await heartbeat(taskId, { status: "cancelled" })
        return
      }
      for (const location of locationList) {
        const { results, sourceErrors: errs } = await searchService.search({
          keywords: keyword,
          location: location || undefined,
          sources: params.sources,
        })
        allResults.push(...results)
        Object.assign(sourceErrors, errs)
        await heartbeat(taskId)
      }
    }

    const seen = new Set<string>()
    const unique = allResults.filter((job) => {
      const key = `${job.title}-${job.company}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    if (unique.length === 0) {
      await heartbeat(taskId, {
        status: "completed",
        totalJobs: 0,
        error: Object.keys(sourceErrors).length > 0 ? Object.values(sourceErrors)[0] : undefined,
      })
      return
    }

    // Save quickly so results show up as soon as possible — enrichment
    // happens afterward, per-job, with progress tracked as it goes.
    const savedJobIds: string[] = []
    for (const result of unique) {
      try {
        const job = await db.job.upsert({
          where: { externalId: result.id },
          create: {
            externalId: result.id,
            title: result.title,
            company: result.company,
            location: result.location,
            description: result.description || "",
            source: result.source,
            sourceUrl: result.url,
            postedDate: result.postedAt ? new Date(result.postedAt) : null,
          },
          update: {
            title: result.title,
            company: result.company,
            location: result.location,
            description: result.description || undefined,
            sourceUrl: result.url,
            postedDate: result.postedAt ? new Date(result.postedAt) : undefined,
          },
        })
        savedJobIds.push(job.id)
      } catch (err) {
        console.warn(`[research-task:${taskId}] Failed to save a job:`, err instanceof Error ? err.message : err)
      }
    }

    await heartbeat(taskId, { totalJobs: savedJobIds.length, jobIds: savedJobIds })

    if (!params.autoFetchDetails && !params.autoAnalyze) {
      await heartbeat(taskId, { status: "completed" })
      return
    }

    const settings = await db.userSettings.findFirst()
    const hasAi = Boolean(settings && (process.env.OPENROUTER_API_KEY || settings.defaultAiProvider === "ollama"))
    let aiService: AiService | null = null
    if (hasAi) {
      try {
        aiService = new AiService(settings!)
      } catch {
        aiService = null
      }
    }

    const profile = params.autoAnalyze
      ? await db.profile.findFirst({
          include: { skills: true, experiences: true, education: true, projects: true, certifications: true },
        })
      : null

    let processed = 0
    for (const jobId of savedJobIds) {
      if (await isCancelled(taskId)) {
        await heartbeat(taskId, { status: "cancelled", processedJobs: processed })
        return
      }

      try {
        let job = await db.job.findUnique({ where: { id: jobId } })
        if (!job) continue

        if (params.autoFetchDetails && isDescriptionThin(job.description)) {
          const result = await enrichJobDescription(job.sourceUrl, job.description, aiService, `[research-task:${taskId}:${jobId}]`)
          if (result.enriched) {
            job = await db.job.update({
              where: { id: jobId },
              data: {
                description: result.description,
                requirements: result.requirements ?? job.requirements,
                responsibilities: result.responsibilities ?? job.responsibilities,
                salaryMin: result.salaryMin ?? undefined,
                salaryMax: result.salaryMax ?? undefined,
                jobType: result.jobType ?? undefined,
                seniorityLevel: result.seniorityLevel ?? undefined,
                remote: result.remote ?? undefined,
                originalLanguage: result.originalLanguage ?? undefined,
                originalDescription: result.originalDescription ?? undefined,
              },
            })
          }
        }

        if (params.autoAnalyze && aiService && profile) {
          try {
            const analysis = await aiService.analyzeJobFit(job, profile, { temperature: settings?.temperature ?? 0.3 })
            await db.jobAnalysis.upsert({
              where: { jobId },
              create: {
                jobId,
                matchScore: analysis.matchScore,
                skillMatch: analysis.skillMatch,
                skillGap: analysis.skillGap,
                experienceMatch: analysis.experienceMatch,
                educationMatch: analysis.educationMatch,
                summary: analysis.summary,
                recommendation: analysis.recommendation,
                suggestedCvFocus: analysis.suggestedCvFocus,
                salaryEstimate: analysis.salaryEstimate,
              },
              update: {
                matchScore: analysis.matchScore,
                skillMatch: analysis.skillMatch,
                skillGap: analysis.skillGap,
                experienceMatch: analysis.experienceMatch,
                educationMatch: analysis.educationMatch,
                summary: analysis.summary,
                recommendation: analysis.recommendation,
                suggestedCvFocus: analysis.suggestedCvFocus,
                salaryEstimate: analysis.salaryEstimate,
              },
            })
          } catch (err) {
            console.warn(`[research-task:${taskId}:${jobId}] Analysis failed:`, err instanceof Error ? err.message : err)
          }
        }
      } catch (err) {
        console.warn(`[research-task:${taskId}:${jobId}] Processing failed:`, err instanceof Error ? err.message : err)
      }

      processed++
      await heartbeat(taskId, { processedJobs: processed })

      // Same reasoning as before: pace requests rather than hammering the
      // AI provider / source sites back-to-back.
      await new Promise((resolve) => setTimeout(resolve, 500))
    }

    await heartbeat(taskId, { status: "completed" })
  } catch (err) {
    console.error(`[research-task:${taskId}] Task failed:`, err)
    await db.researchTask
      .update({
        where: { id: taskId },
        data: { status: "failed", error: err instanceof Error ? err.message : "Unknown error", lastHeartbeat: new Date() },
      })
      .catch(() => {})
  }
}
