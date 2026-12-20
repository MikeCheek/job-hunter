import type { SavedSearch } from "@prisma/client"
import { db } from "@/lib/db"
import { runResearchTask } from "@/lib/services/research-task"

// Starts a saved search. `done` resolves with the ids of the jobs that weren't
// in the database before, and rejects if the search failed.
export async function runSavedSearch(search: SavedSearch, quiet = false): Promise<{ taskId: string; done: Promise<string[]> }> {
  const params = {
    keywords: search.keywords,
    locations: search.locations,
    sources: search.sources,
    autoFetchDetails: search.autoFetchDetails,
    autoAnalyze: search.autoAnalyze,
    seniorityLevel: search.seniorityLevel,
    jobType: search.jobType,
    remote: search.remote,
    thorough: search.thorough,
  }
  const task = await db.researchTask.create({ data: { status: "running", prompt: search.prompt, ...params } })
  await db.savedSearch.update({ where: { id: search.id }, data: { lastRunAt: new Date() } })

  const done = runResearchTask(task.id, { ...params, quiet }).then(async (newJobIds) => {
    const finished = await db.researchTask.findUnique({ where: { id: task.id }, select: { status: true, error: true } })
    if (finished?.status === "failed") throw new Error(finished.error || "Search failed")
    return newJobIds
  })
  return { taskId: task.id, done }
}
