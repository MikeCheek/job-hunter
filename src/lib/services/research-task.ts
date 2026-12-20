import { db } from "@/lib/db"
import { getAiService } from "@/lib/ai"
import { JobSearchService, type JobSearchResult } from "@/lib/services/job-search"
import { countryCode, countryName, listedCountryCodes } from "@/lib/locations"
import { mentionsKeywords, searchTargets, type SearchTarget } from "@/lib/search-targets"
import { adzunaCovers } from "@/lib/services/job-search/adzuna"
import { notify } from "@/lib/services/notify"
import type { Prisma } from "@prisma/client"
import type { FullProfile } from "@/types"
import { adEvidence, hasNoDescription, isDescriptionThin, readAd, saveAdReading, scoreJob } from "@/lib/services/job-enrichment"
import { adzunaKeys } from "@/lib/services/settings"
import { indeedDomainOf } from "@/lib/services/job-search/indeed-url"
import { dedupeExactPostings, legacyPostingId, postingId } from "@/lib/services/job-search/job-id"
import { extractJobListings } from "@/lib/services/job-listings-fetch"
import { buildSearchUrlFromTemplate } from "@/lib/services/job-source-template"
import { startProcess, startStep, completeStep, failStep, addDynamicStep, completeProcess, failProcess } from "@/lib/process-tracker"

// If a task is still marked "running" but hasn't heartbeated in this long,
// the process that was supposed to be working on it is almost certainly
// dead (container restart, crash, etc.) — cancelRequested will never be
// observed by a process that no longer exists, so the task would
// otherwise stay stuck in "running" forever with no way to actually stop
// it. Slow phases aren't mistaken for a dead task: see keepAlive().
const STALE_THRESHOLD_MS = 2 * 60 * 1000
const HEARTBEAT_INTERVAL_MS = 30 * 1000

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

async function heartbeat(taskId: string, extra: Prisma.ResearchTaskUpdateInput = {}): Promise<void> {
  await db.researchTask.update({ where: { id: taskId }, data: { ...extra, lastHeartbeat: new Date() } })
}

// Cheap, local, no-AI-call relevance check: what fraction of the
// candidate's own skill names appear (as a substring, case-insensitive)
// in the job's title + description. Deliberately crude — it only exists
// to catch jobs with essentially ZERO keyword overlap with the
// candidate's actual skills, not to make a real judgment call the way the
// AI analysis does. A job scoring 0 here almost certainly wasn't going to
// score well in a real analysis either, so skipping the automatic AI call
// for it costs little accuracy while saving a real request — manual
// per-job analysis is never blocked by this, only the automatic pipeline.
function estimateLocalRelevance(job: { title: string; description: string }, profile: FullProfile): number {
  const skills = profile.skills.map((s) => s.name.toLowerCase()).filter(Boolean)
  if (skills.length === 0) return 1 // no skills on file — no signal either way, don't skip anything

  const haystack = `${job.title} ${job.description}`.toLowerCase()
  const matches = skills.filter((skill) => skill.length > 2 && haystack.includes(skill)).length
  return matches / skills.length
}

const MIN_LOCAL_RELEVANCE = 0.03 // effectively "at least one real keyword match somewhere"

export interface ResearchTaskParams {
  keywords: string[]
  locations: string[]
  sources: string[]
  autoFetchDetails: boolean
  autoAnalyze: boolean
  seniorityLevel?: string | null
  jobType?: string | null
  remote?: boolean | null
  thorough?: boolean
  // Don't announce the end: whoever started it does.
  quiet?: boolean
}

// How one source did in one place.
export interface SearchCoverage {
  place: string
  country: string | null
  source: string
  // "not covered": the source has no jobs there. "skipped": it had stopped
  // answering by then.
  status: "ok" | "failed" | "not covered" | "skipped"
  found: number
  problem?: string
  note?: string
}

const PAUSE_MS = 2_000
// When a site asks to slow down.
const LONG_PAUSE_MS = 60_000
const MAX_LONG_PAUSES = 3
const SOURCE_NAMES: Record<string, string> = { linkedin: "LinkedIn", indeed: "Indeed", adzuna: "Adzuna" }
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Boards add jobs from other countries when they have few in the one asked for.
export function inTargetCountry(location: string, target: Pick<SearchTarget, "country">): boolean {
  const countries = listedCountryCodes(location)
  return !target.country || countries.length === 0 || countries.includes(target.country)
}

// Beats on a timer for as long as the task's code is running, whatever it is
// waiting for. A single AI call can outlast the stale threshold by far on a
// local model, and the task would be declared dead while still working.
function keepAlive(taskId: string): () => void {
  const timer = setInterval(() => {
    db.researchTask
      .updateMany({ where: { id: taskId, status: "running" }, data: { lastHeartbeat: new Date() } })
      .catch(() => {})
  }, HEARTBEAT_INTERVAL_MS)
  timer.unref?.()
  return () => clearInterval(timer)
}

async function isCancelled(taskId: string): Promise<boolean> {
  const task = await db.researchTask.findUnique({ where: { id: taskId }, select: { cancelRequested: true } })
  return task?.cancelRequested ?? true // treat a deleted task as cancelled
}

// Saves a search result, or updates the job if this posting is already there.
async function saveResult(result: JobSearchResult, country: string | null): Promise<{ id: string; isNew: boolean }> {
  let existing = await db.job.findUnique({ where: { externalId: result.id } })
  if (!existing && (result.source === "linkedin" || result.source === "indeed")) {
    const saved = await db.job.findUnique({
      where: { externalId: legacyPostingId(result.source, result.title, result.company) },
    })
    // The old id was shared by every posting with this title and company, so
    // the job is only taken over if it's really this one.
    if (saved && postingId(result.source, { ...saved, url: saved.sourceUrl }) === result.id) existing = saved
  }

  country = countryCode(result.location) ?? country
  const data = {
    externalId: result.id,
    title: result.title,
    company: result.company,
    location: result.location,
    sourceUrl: result.url,
    ...(country && { country }),
    lastSeenAt: new Date(),
  }
  if (!existing) {
    const job = await db.job.create({
      data: {
        ...data,
        description: result.description || "",
        source: result.source,
        textState: result.isSnippet ? "snippet" : null,
        jobType: result.jobType,
        salaryMin: result.salaryMin,
        salaryMax: result.salaryMax,
        currency: result.currency,
        salaryPeriod: result.salaryPeriod,
        postedDate: result.postedAt ? new Date(result.postedAt) : null,
      },
    })
    return { id: job.id, isNew: true }
  }
  await db.job.update({
    where: { id: existing.id },
    data: {
      ...data,
      // Search results only carry a short snippet (or the "No description
      // available" placeholder). Only overwrite when the new text is
      // substantial, otherwise a re-run of the same search would wipe out a
      // description that was already enriched.
      description: isDescriptionThin(result.description) || result.isSnippet ? undefined : result.description,
      postedDate: result.postedAt ? new Date(result.postedAt) : undefined,
    },
  })
  return { id: existing.id, isNew: false }
}

// The actual work — deliberately NOT awaited by the route handler that
// calls it, so it keeps running on the server after the HTTP response is
// already sent. This process stays alive as a long-running Node server
// (not a serverless function that gets torn down after responding), so
// this genuinely continues regardless of whether the browser tab that
// started it is still open.
export async function runResearchTask(taskId: string, params: ResearchTaskParams): Promise<string[]> {
  const newJobIds: string[] = []
  const stopKeepAlive = keepAlive(taskId)
  const plannedSteps = ["Search job boards", "Save results"]
  if (params.autoFetchDetails) plannedSteps.push("Enrich descriptions")
  if (params.autoAnalyze) plannedSteps.push("Analyze top matches")
  const processId = await startProcess("job-search", `Job search: ${params.keywords.join(", ")}`, plannedSteps)
  try {
    const searchService = new JobSearchService()
    const allResults: JobSearchResult[] = []
    const cachedJobs = new Map<string, string>()
    const sourceErrors: Record<string, string> = {}
    const home = (await db.profile.findFirst({ select: { location: true } }))?.location

    const targets = searchTargets(params.locations, home)
    const boards = params.sources.filter((source) => source !== "custom")
    const searches = targets.length * params.keywords.length
    // Three pages of LinkedIn per place, unless that adds up to hundreds.
    const pages = !params.thorough ? 1 : searches <= 20 ? 3 : searches <= 60 ? 2 : 1

    const { ai: aiService, settings, reason: aiUnavailable } = await getAiService()

    // Countries by result, for ads that don't say.
    const countryOfResult = new Map<string, string>()
    // Each place's best results come before any place's last ones.
    const rankOfResult = new Map<string, number>()
    const coverage = new Map<string, SearchCoverage>()
    const stopped = new Set<string>()
    let elsewhere = 0
    let searched = 0
    const noteCoverage = (target: SearchTarget, source: string, entry: Pick<SearchCoverage, "status" | "found" | "problem" | "note">) => {
      const key = `${target.label}|${source}`
      const before = coverage.get(key)
      coverage.set(key, {
        place: target.label,
        country: target.country,
        source,
        ...entry,
        // With several keywords, one that worked counts.
        ...(before?.status === "ok" && { status: "ok" }),
        found: (before?.found ?? 0) + entry.found,
      })
    }

    await startStep(processId, "Search job boards")
    for (const keyword of params.keywords) {
      for (const target of boards.length > 0 ? targets : []) {
        if (await isCancelled(taskId)) {
          await heartbeat(taskId, { status: "cancelled", stage: null })
          await failProcess(processId, "Cancelled by user")
          return newJobIds
        }
        searched++
        await heartbeat(taskId, { stage: `Searching ${target.label}${searches > 1 ? ` (${searched} of ${searches})` : ""}` })

        const ask: string[] = []
        for (const source of boards) {
          const uncovered = source === "adzuna" && target.fromRegion && target.country && !adzunaCovers(target.country)
          if (uncovered) noteCoverage(target, source, { status: "not covered", found: 0 })
          else if (stopped.has(source)) noteCoverage(target, source, { status: "skipped", found: 0, problem: sourceErrors[source] })
          else ask.push(source)
        }
        if (ask.length === 0) continue

        const query = {
          keywords: keyword,
          location: target.location || undefined,
          seniorityLevel: params.seniorityLevel,
          jobType: params.jobType,
          remote: params.remote || target.remoteOnly,
          indeedDomain: (target.country && indeedDomainOf(target.country)) || settings?.indeedDomain,
          adzuna: adzunaKeys(settings),
          pages,
        }
        const answer = await searchService.search({ ...query, sources: ask })
        // Asked too often: in a long search it's worth waiting once.
        const limited = Object.keys(answer.unavailable).filter((source) => answer.unavailable[source])
        if (limited.length > 0 && searches > 1) {
          await heartbeat(taskId, { stage: `Waiting a minute: ${limited.map((source) => SOURCE_NAMES[source]).join(" and ")} asked to slow down` })
          await wait(LONG_PAUSE_MS)
          const again = await searchService.search({ ...query, sources: limited })
          answer.results.push(...again.results)
          for (const source of limited) {
            delete answer.sourceErrors[source]
            delete answer.unavailable[source]
          }
          Object.assign(answer.sourceErrors, again.sourceErrors)
          Object.assign(answer.unavailable, again.unavailable)
        }
        for (const source of Object.keys(answer.unavailable)) stopped.add(source)

        const here = answer.results.filter((result) => inTargetCountry(result.location, target))
        elsewhere += answer.results.length - here.length
        const ranks: Record<string, number> = {}
        for (const result of here) {
          const rank = (ranks[result.source] = (ranks[result.source] ?? 0) + 1)
          rankOfResult.set(result.id, Math.min(rank, rankOfResult.get(result.id) ?? Infinity))
          const country = countryCode(result.location) ?? target.country
          if (country && !countryOfResult.has(result.id)) countryOfResult.set(result.id, country)
        }
        allResults.push(...here)
        for (const source of ask) {
          const problem = answer.sourceErrors[source]
          noteCoverage(target, source, { status: problem ? "failed" : "ok", found: here.filter((r) => r.source === source).length, problem })
          if (problem) {
            // A long list of places with the same problem is one problem.
            const known = Object.values(sourceErrors).includes(problem)
            if (!known) sourceErrors[sourceErrors[source] ? `${source}:${target.label}` : source] = problem
          }
        }
        await heartbeat(taskId, { coverage: [...coverage.values()] as unknown as Prisma.InputJsonValue })
        const errors = Object.values(answer.sourceErrors)
        await addDynamicStep(
          processId,
          `Searched "${keyword}" in ${target.label}`,
          here.length === 0 && errors.length > 0 ? "failed" : "done",
          [`Found ${here.length} result${here.length === 1 ? "" : "s"}`, ...errors].join(". ")
        )
        if (searched < searches) await wait(PAUSE_MS)
      }

      // Custom (job-source-derived) jobs aren't re-scraped on every
      // search — they're already saved from whenever their source was
      // registered/refreshed. This surfaces whichever of them match the
      // current keyword as part of THIS search's results, the same way a
      // LinkedIn/Indeed result would appear, without hitting the source
      // page again.
      if (params.sources.includes("custom")) {
        const templatedSources = await db.jobSource.findMany({
          where: { searchUrlTemplate: { not: null } },
        })

        const templatedSourceIds = new Set(templatedSources.map((s) => s.id))

        if (aiService) {
          for (const jobSource of templatedSources) {
            try {
              const searchUrl = buildSearchUrlFromTemplate(jobSource.searchUrlTemplate!, {
                keywords: keyword,
                location: targets[0].location,
              })
              const extracted = await extractJobListings(searchUrl, aiService)
              allResults.push(...extracted.results)
              noteCoverage(targets[0], `custom:${jobSource.name}`, { status: "ok", found: extracted.results.length })
            } catch (err) {
              const message = err instanceof Error ? err.message : String(err)
              noteCoverage(targets[0], `custom:${jobSource.name}`, { status: "failed", found: 0, problem: message })
              sourceErrors[`custom:${jobSource.name}`] = `${jobSource.name} couldn't be searched: ${message}`
              console.warn(`[research-task:${taskId}] Templated search failed for source "${jobSource.name}":`, message)
            }
          }
        } else if (templatedSources.length > 0) {
          sourceErrors.custom = `My Job Sources couldn't be searched: ${aiUnavailable}`
          for (const jobSource of templatedSources) {
            noteCoverage(targets[0], `custom:${jobSource.name}`, {
              status: "skipped", found: 0, problem: aiUnavailable ?? "No AI provider configured",
            })
          }
        }

        // Sources WITHOUT a template fall back to filtering whatever was
        // already saved from them — no live re-fetch, no AI call, since
        // there's no query-specific URL to fetch in the first place.
        const matches = await db.job.findMany({
          where: {
            source: "custom",
            // Spelled out because SQL's NOT IN never matches a job without a
            // source.
            AND: { OR: [{ jobSourceId: null }, { jobSourceId: { notIn: Array.from(templatedSourceIds) } }] },
            OR: [
              { title: { contains: keyword, mode: "insensitive" } },
              { description: { contains: keyword, mode: "insensitive" } },
            ],
          },
          take: 50,
        })
        for (const job of matches) cachedJobs.set(job.id, job.title)
        noteCoverage({ label: "Previously saved listings", location: "", country: null, remoteOnly: false, fromRegion: false }, "custom", {
          status: "ok", found: matches.length, note: "Matched saved listings without refreshing their source pages.",
        })
        await heartbeat(taskId, { coverage: [...coverage.values()] as unknown as Prisma.InputJsonValue })
      }
    }
    await completeStep(processId, "Search job boards")

    // Settings → Exclude Keywords: drop results whose TITLE contains one
    // (matching the description too would exclude far too much — e.g.
    // "no sales experience needed").
    const excluded = (settings?.excludeKeywords ?? []).map((k) => k.toLowerCase()).filter(Boolean)
    let excludedCount = 0
    const keepTitle = (title: string) => {
      if (!excluded.some((word) => title.toLowerCase().includes(word))) return true
      excludedCount++
      return false
    }
    allResults.sort((a, b) => (rankOfResult.get(a.id) ?? 0) - (rankOfResult.get(b.id) ?? 0))
    const unique = dedupeExactPostings(allResults).filter((job) => keepTitle(job.title))
    const existingCustomIds = new Set([...cachedJobs].filter(([, title]) => keepTitle(title)).map(([id]) => id))
    if (elsewhere > 0) {
      await addDynamicStep(processId, "Checked the countries", "done", `Left out ${elsewhere} result${elsewhere === 1 ? "" : "s"} from other countries`)
    }
    if (excludedCount > 0) {
      await addDynamicStep(processId, "Applied exclude keywords", "done", `Skipped ${excludedCount} result${excludedCount === 1 ? "" : "s"}`)
    }

    // Told even when another board found something: otherwise a board that never
    // answers goes unnoticed.
    const sourceProblem = [...new Set(Object.values(sourceErrors))].join(" ")

    if (allResults.length === 0 && existingCustomIds.size === 0 && params.sources.length > 0 && params.sources.every((source) => sourceErrors[source])) {
      await heartbeat(taskId, { status: "failed", totalJobs: 0, error: sourceProblem })
      await failProcess(processId, sourceProblem)
      return newJobIds
    }
    if (unique.length === 0 && existingCustomIds.size === 0) {
      await heartbeat(taskId, { status: "completed", totalJobs: 0, error: sourceProblem || undefined })
      await completeStep(processId, "Save results", "No results found")
      await completeProcess(processId)
      return newJobIds
    }

    // Save quickly so results show up as soon as possible — enrichment
    // happens afterward, per-job, with progress tracked as it goes.
    await startStep(processId, "Save results")
    const savedJobIds: string[] = [...existingCustomIds]
    for (const result of unique) {
      try {
        const { id, isNew } = await saveResult(result, countryOfResult.get(result.id) ?? null)
        savedJobIds.push(id)
        if (isNew) newJobIds.push(id)
      } catch (err) {
        console.warn(`[research-task:${taskId}] Failed to save a job:`, err instanceof Error ? err.message : err)
      }
    }

    await heartbeat(taskId, { totalJobs: savedJobIds.length, jobIds: savedJobIds })
    await completeStep(processId, "Save results", `${savedJobIds.length} job${savedJobIds.length === 1 ? "" : "s"} saved`)

    if (!params.autoFetchDetails && !params.autoAnalyze) {
      await heartbeat(taskId, { status: "completed", error: sourceProblem || undefined })
      await completeProcess(processId)
      return newJobIds
    }

    const profile = params.autoAnalyze
      ? await db.profile.findFirst({
          include: { skills: true, experiences: true, education: true, projects: true, certifications: true },
        })
      : null

    const shortlistLimit = 8
    const analyzeLimit = params.thorough ? Infinity : shortlistLimit
    const BATCH_SIZE = 3 // small batches — see analyzeBatch's own reasoning on why not larger

    // Phase 1 — read every ad that isn't complete, without AI. Translating them
    // here took most of a search's time, for jobs nobody might open: that
    // happens when a job is opened (see job-enrichment.ts).
    if (params.autoFetchDetails) await startStep(processId, "Enrich descriptions")
    let processed = 0
    let unread = 0
    let readProblem = ""
    let rateLimited = false
    let longPauses = 0
    for (const jobId of params.autoFetchDetails ? savedJobIds : []) {
      if (await isCancelled(taskId)) {
        await heartbeat(taskId, { status: "cancelled", processedJobs: processed })
        await failProcess(processId, "Cancelled by user")
        return newJobIds
      }

      let fetched = false
      try {
        const job = await db.job.findUnique({ where: { id: jobId } })
        if (!job) continue

        const needsText = job.textState !== "snippet" && isDescriptionThin(job.description)
        if (rateLimited && needsText) unread++
        else if (needsText) {
          fetched = true
          await heartbeat(taskId, { stage: `Reading the ads (${processed + 1} of ${savedJobIds.length})` })
          let result = await readAd(job.sourceUrl, `[research-task:${taskId}:${jobId}]`)
          while (result.rateLimited && longPauses < MAX_LONG_PAUSES && savedJobIds.length > 20) {
            longPauses++
            await heartbeat(taskId, { stage: "Waiting a minute: the site asked to slow down" })
            await wait(LONG_PAUSE_MS)
            if (await isCancelled(taskId)) break
            result = await readAd(job.sourceUrl, `[research-task:${taskId}:${jobId}]`)
          }
          await saveAdReading(job, result)
          if (result.problem && !result.closed) {
            unread++
            readProblem = result.problem
            rateLimited = Boolean(result.rateLimited)
          }
        }
      } catch (err) {
        console.warn(`[research-task:${taskId}:${jobId}] Enrichment failed:`, err instanceof Error ? err.message : err)
      }

      processed++
      await heartbeat(taskId, { processedJobs: processed })

      // Pace real fetches rather than hammering source sites back-to-back
      // (no need to wait when nothing was fetched for this job).
      if (fetched) await new Promise((resolve) => setTimeout(resolve, 1500))
    }
    if (!params.autoFetchDetails) {
      await heartbeat(taskId, { processedJobs: savedJobIds.length })
    }
    if (params.autoFetchDetails) {
      await completeStep(processId, "Enrich descriptions", `${processed - unread} of ${processed} jobs read`)
    }

    const unreadProblem = unread > 0
      ? `${unread} job${unread === 1 ? "" : "s"} could not be read in full during this search. ${readProblem} Use Check listing on a result to try again.`
      : ""

    // Phase 2 — rank by cheap local relevance and analyze only the top N.
    // Analyzing every single result was wasteful for searches returning
    // many jobs when only a handful are ever going to be worth reading
    // closely — this limits automatic analysis to what's actually likely
    // to matter, batched to cut the number of AI calls further.
    // Anything the AI couldn't do is shown on the search, which would otherwise
    // look like it simply found nothing worth a score.
    let aiProblem: string | undefined
    if (params.autoAnalyze && !aiService) aiProblem = `Jobs weren't analyzed: ${aiUnavailable}`
    else if (params.autoAnalyze && !profile) aiProblem = "Jobs weren't analyzed: fill in your profile first."
    if (aiProblem) await addDynamicStep(processId, "Analyze top matches", "failed", aiProblem)

    if (params.autoAnalyze && aiService && profile) {
      if (await isCancelled(taskId)) {
        await heartbeat(taskId, { status: "cancelled" })
        await failProcess(processId, "Cancelled by user")
        return newJobIds
      }
      await startStep(processId, "Analyze top matches")

      const allJobs = await db.job.findMany({
        where: { id: { in: savedJobIds }, closed: false },
        include: { analysis: { select: { scoreEvidence: true } } },
      })
      const candidates = allJobs
        .filter((job) => !hasNoDescription(job.description))
        .map((job) => ({ job, relevance: estimateLocalRelevance(job, profile), mentioned: mentionsKeywords(job, params.keywords) }))
        .filter((r) => params.thorough || r.relevance >= MIN_LOCAL_RELEVANCE)
        .sort((a, b) => Number(b.mentioned) - Number(a.mentioned) || b.relevance - a.relevance)
        .map((r) => r.job)

      // Verify a bounded shortlist of partial ads before scoring them. Sources
      // that decline a request keep their snippet and its evidence label.
      const canVerify = params.autoFetchDetails && !rateLimited
      const shortlist = canVerify
        ? candidates.filter((job) => job.textState === "snippet" && job.sourceUrl &&
            (!job.lastCheckedAt || Date.now() - job.lastCheckedAt.getTime() > 24 * 60 * 60 * 1000)).slice(0, shortlistLimit)
        : []
      const verified = new Map<string, (typeof candidates)[number]>()
      for (const [index, job] of shortlist.entries()) {
        if (await isCancelled(taskId)) {
          await heartbeat(taskId, { status: "cancelled" })
          await failProcess(processId, "Cancelled by user")
          return newJobIds
        }
        await heartbeat(taskId, { stage: `Checking original ads (${index + 1} of ${shortlist.length})` })
        const result = await readAd(job.sourceUrl, `[research-task:${taskId}:${job.id}:verify]`)
        try {
          verified.set(job.id, { ...job, ...await saveAdReading(job, result) })
        } catch (error) {
          console.warn(`[research-task:${taskId}:${job.id}] Could not save the listing check:`, error)
        }
        if (result.rateLimited) break
        if (index + 1 < shortlist.length) await wait(1500)
      }

      const ranked = candidates
        .map((job) => verified.get(job.id) ?? job)
        .filter((job) => !job.closed && (!job.analysis ||
          (adEvidence(job) === "full" && job.analysis.scoreEvidence !== "full" && verified.has(job.id))))
        .slice(0, analyzeLimit)

      console.log(`[research-task:${taskId}] Auto-analyzing top ${ranked.length} of ${allJobs.length} jobs by local relevance, in batches of ${BATCH_SIZE}`)

      // A page's raw text is long and full of other things: those jobs are
      // cleaned up and scored one by one.
      const ready = ranked.filter((job) => job.textState !== "raw")
      const batches: (typeof ranked)[] = []
      for (let i = 0; i < ready.length; i += BATCH_SIZE) batches.push(ready.slice(i, i + BATCH_SIZE))
      batches.push(...ranked.filter((job) => job.textState === "raw").map((job) => [job]))

      let analyzed = 0
      let failure = ""
      for (const batch of batches) {
        if (await isCancelled(taskId)) {
          await heartbeat(taskId, { status: "cancelled" })
          await failProcess(processId, "Cancelled by user")
          return newJobIds
        }

        await heartbeat(taskId, { stage: `Comparing with your profile (${Math.min(analyzed + 1, ranked.length)} of ${ranked.length})` })
        try {
          if (batch[0].textState === "raw") {
            const { analysis, text } = await scoreJob(batch[0], profile, aiService)
            if (text) await db.job.update({ where: { id: batch[0].id }, data: text })
            await db.jobAnalysis.upsert({
              where: { jobId: batch[0].id },
              create: { jobId: batch[0].id, ...analysis, scoreEvidence: "raw" },
              update: { ...analysis, scoreEvidence: "raw" },
            })
            analyzed++
            await heartbeat(taskId)
            continue
          }
          const results = await aiService.analyzeBatch(batch, profile)
          for (const job of batch) {
            const analysis = results.get(job.id)
            if (!analysis) {
              console.warn(`[research-task:${taskId}:${job.id}] No analysis returned for this job in its batch`)
              continue
            }
            await db.jobAnalysis.upsert({
              where: { jobId: job.id },
              create: { jobId: job.id, ...analysis, scoreEvidence: adEvidence(job) },
              update: { ...analysis, scoreEvidence: adEvidence(job) },
            })
            analyzed++
          }
        } catch (err) {
          failure = err instanceof Error ? err.message : String(err)
          console.warn(`[research-task:${taskId}] Batch analysis failed for a group of ${batch.length} jobs:`, err instanceof Error ? err.message : err)
        }

        await heartbeat(taskId)
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      const missing = ranked.length - analyzed
      if (missing > 0) {
        aiProblem = `${missing} of ${ranked.length} jobs couldn't be analyzed: ${failure || "the AI left them out of its answer"}`
      }
      const detail = aiProblem ?? `${analyzed} job${analyzed === 1 ? "" : "s"} analyzed`
      if (missing > 0 && analyzed === 0) await failStep(processId, "Analyze top matches", detail)
      else await completeStep(processId, "Analyze top matches", detail)
    }

    if (!params.quiet && (targets.length > 1 || params.thorough)) {
      const countries = new Set(unique.map((job) => countryOfResult.get(job.id)).filter(Boolean))
      const where = countries.size > 1 ? ` in ${countries.size} countries` : countries.size === 1 ? ` in ${countryName([...countries][0]!)}` : ""
      await notify("info", `Search finished: ${savedJobIds.length} job${savedJobIds.length === 1 ? "" : "s"}${where} for ${params.keywords.join(", ")}. See Searches.`)
    }
    await heartbeat(taskId, { status: "completed", stage: null, error: [sourceProblem, unreadProblem, aiProblem].filter(Boolean).join(" ") || undefined })
    await completeProcess(processId)
  } catch (err) {
    console.error(`[research-task:${taskId}] Task failed:`, err)
    await failProcess(processId, err instanceof Error ? err.message : "Unknown error")
    await db.researchTask
      .update({
        where: { id: taskId },
        data: { status: "failed", error: err instanceof Error ? err.message : "Unknown error", lastHeartbeat: new Date() },
      })
      .catch(() => {})
  } finally {
    stopKeepAlive()
  }
  return newJobIds
}
