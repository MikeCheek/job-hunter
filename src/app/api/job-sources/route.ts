import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { getAiService } from "@/lib/ai"
import { assertPublicUrl } from "@/lib/net/safe-fetch"
import { isDescriptionThin } from "@/lib/services/job-enrichment"
import { extractJobListings } from "@/lib/services/job-listings-fetch"
import { templateHasPlaceholder } from "@/lib/services/job-source-template"
import { startProcess, startStep, completeStep, failStep, completeProcess, failProcess } from "@/lib/process-tracker"

const PLANNED_STEPS = ["Test connection", "Fetch page", "Extract with AI", "Organize & save"]

export async function GET() {
  try {
    const sources = await db.jobSource.findMany({ orderBy: { createdAt: "desc" } })
    return NextResponse.json(sources)
  } catch {
    return NextResponse.json({ error: "Failed to fetch job sources" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  let processId: string | null = null
  try {
    const { url, name, searchUrlTemplate } = await req.json()
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "A URL is required" }, { status: 400 })
    }

    // Cheap validation first, before any network/AI work is spent.
    if (searchUrlTemplate && !templateHasPlaceholder(searchUrlTemplate)) {
      return NextResponse.json({ error: 'Search URL template must include "{keywords}" — e.g. https://company.com/jobs?q={keywords}' }, { status: 400 })
    }

    processId = await startProcess("job-source-extraction", `Adding job source: ${name || url}`, PLANNED_STEPS)

    await startStep(processId, "Test connection")
    try {
      await assertPublicUrl(url)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid URL"
      await failStep(processId, "Test connection", message)
      await failProcess(processId, message)
      return NextResponse.json({ error: message }, { status: 400 })
    }
    await completeStep(processId, "Test connection")

    // AI is only needed for pages that aren't a known ATS (Greenhouse,
    // Lever, SmartRecruiters have JSON APIs); extractJobListings explains
    // the problem itself if AI turns out to be required but unavailable.
    const { ai: aiService } = await getAiService()

    await startStep(processId, "Fetch page")
    let extracted
    try {
      extracted = await extractJobListings(url, aiService)
      await completeStep(processId, "Fetch page")
      await startStep(processId, "Extract with AI")
      await completeStep(processId, "Extract with AI", `Found ${extracted.results.length} listing${extracted.results.length === 1 ? "" : "s"}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to extract listings from this page"
      await failStep(processId, "Fetch page", message)
      await failProcess(processId, message)
      await db.jobSource.upsert({
        where: { url },
        create: { name: name || url, url, lastError: message },
        update: { lastError: message, lastFetchedAt: new Date() },
      }).catch(() => {})
      return NextResponse.json({ error: message }, { status: 400 })
    }

    if (extracted.results.length === 0) {
      const reason = extracted.notes[0] || "No job listings could be identified on this page"
      await failStep(processId, "Organize & save", reason)
      await failProcess(processId, reason)
      await db.jobSource.upsert({
        where: { url },
        create: { name: name || extracted.companyName || url, url, lastError: reason },
        update: { lastError: reason, lastFetchedAt: new Date() },
      }).catch(() => {})
      return NextResponse.json({ error: reason }, { status: 400 })
    }

    await startStep(processId, "Organize & save")

    // Dedupe by ID (a hash of title+company+url, or the posting URL for ATS
    // results), then sort deterministically by title.
    const byId = new Map(extracted.results.map((job) => [job.id, job]))
    const sorted = Array.from(byId.values()).sort((a, b) => a.title.localeCompare(b.title))

    const uniqueUrls = new Set(sorted.map((j) => j.url)).size
    if (uniqueUrls < sorted.length * 0.5 && sorted.length > 1) {
      const warning = `Only found ${uniqueUrls} distinct links among ${sorted.length} listings — some jobs may link to the same page rather than their own detail page.`
      console.warn(`[job-sources] ${warning}`)
      extracted.notes.push(warning)
    }

    // Created before saving jobs so each job can be linked via jobSourceId.
    const source = await db.jobSource.upsert({
      where: { url },
      create: {
        name: name || extracted.companyName || new URL(url).hostname,
        url,
        searchUrlTemplate: searchUrlTemplate || null,
        lastFetchedAt: new Date(),
        lastJobCount: sorted.length,
      },
      update: {
        lastFetchedAt: new Date(),
        lastJobCount: sorted.length,
        lastError: null,
        ...(searchUrlTemplate !== undefined && { searchUrlTemplate: searchUrlTemplate || null }),
      },
    })

    let savedCount = 0
    for (const job of sorted) {
      const hasDescription = !isDescriptionThin(job.description)
      try {
        await db.job.upsert({
          where: { externalId: job.id },
          create: {
            externalId: job.id,
            title: job.title,
            company: job.company,
            location: job.location || null,
            description: hasDescription ? job.description : "No description available",
            source: "custom",
            sourceUrl: job.url,
            jobSourceId: source.id,
            hidden: true,
          },
          update: {
            title: job.title,
            company: job.company,
            location: job.location || undefined,
            ...(hasDescription && { description: job.description }),
            jobSourceId: source.id,
          },
        })
        savedCount++
      } catch (err) {
        console.warn(`[job-sources] Failed to save listing "${job.title}":`, err instanceof Error ? err.message : err)
      }
    }

    if (savedCount !== sorted.length) {
      await db.jobSource.update({ where: { id: source.id }, data: { lastJobCount: savedCount } })
    }

    await completeStep(processId, "Organize & save", `Saved ${savedCount} job${savedCount === 1 ? "" : "s"}`)
    await completeProcess(processId)

    return NextResponse.json({
      source,
      jobsSaved: savedCount,
      notes: extracted.notes,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to add job source"
    console.error("Failed to add job source:", error)
    await failProcess(processId, message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
