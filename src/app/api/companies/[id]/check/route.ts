import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import * as cheerio from "cheerio"
import { tryKnownAtsPlatform } from "@/lib/services/ats-detection"
import { extractJobListings } from "@/lib/services/job-listings-fetch"
import { getAiService } from "@/lib/ai"
import { safeGet } from "@/lib/net/safe-fetch"

interface ScrapedJob {
  title: string
  url: string
  location?: string
}

async function scrapeCareerPage(url: string): Promise<ScrapedJob[]> {
  // Same extraction pipeline as Job Sources: known ATS APIs first
  // (Greenhouse/Lever/SmartRecruiters), then the AI page reader, which
  // handles arbitrary careers pages far better than link heuristics.
  const { ai } = await getAiService()
  try {
    const extracted = ai ? await extractJobListings(url, ai) : await tryKnownAtsPlatform(url)
    if (extracted && extracted.results.length > 0) {
      return extracted.results.map((r) => ({ title: r.title, url: r.url, location: r.location || undefined }))
    }
  } catch (err) {
    console.warn(`[COMPANY_CHECK] Structured extraction failed for ${url}, using link heuristics:`, err instanceof Error ? err.message : err)
  }

  // Last resort (no AI configured, or extraction found nothing): look for
  // links that look like individual postings.

  const jobs: ScrapedJob[] = []

  try {
    const { data: html } = await safeGet(url, {
      timeout: 15000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    })

    const $ = cheerio.load(html)
    const resolve = (href: string) => {
      try {
        return new URL(href, url).toString()
      } catch {
        return null
      }
    }

    // Generic heuristic: links whose URL looks like an individual posting
    // (…/jobs/123, …/careers/senior-engineer, …/positions/…), excluding
    // navigation links back to the listing page itself.
    const POSTING_PATH = /\/(jobs?|careers?|positions?|openings?|vacanc(y|ies)|opportunit(y|ies))\/[^/?#]{3,}/i
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href") || ""
      const fullUrl = resolve(href)
      const title = $(el).text().replace(/\s+/g, " ").trim()
      if (!fullUrl || !title || title.length > 150) return
      if (!POSTING_PATH.test(new URL(fullUrl).pathname)) return
      if (fullUrl.replace(/\/$/, "") === url.replace(/\/$/, "")) return
      if (!jobs.some((j) => j.url === fullUrl)) {
        jobs.push({ title, url: fullUrl })
      }
    })
  } catch (err) {
    throw new Error(`Failed to scrape career page ${url}: ${err instanceof Error ? err.message : "unknown error"}`)
  }

  return jobs
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const company = await db.company.findUnique({
      where: { id },
    })

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 })
    }

    if (!company.careerPageUrl) {
      return NextResponse.json(
        { error: "No career page URL set for this company" },
        { status: 400 }
      )
    }

    const scrapedJobs = await scrapeCareerPage(company.careerPageUrl)
    const existingJobs = await db.companyJob.findMany({
      where: { companyId: id },
      select: { url: true },
    })

    const existingUrls = new Set(existingJobs.map((j) => j.url).filter(Boolean))
    const newJobs: ScrapedJob[] = []

    for (const job of scrapedJobs) {
      if (job.url && !existingUrls.has(job.url)) {
        newJobs.push(job)
      }
    }

    // "New" means new since the previous check, not "ever discovered".
    await db.companyJob.updateMany({ where: { companyId: id, isNew: true }, data: { isNew: false } })

    const createdJobs = await Promise.all(
      newJobs.map((job) =>
        db.companyJob.create({
          data: {
            companyId: id,
            title: job.title,
            url: job.url,
            location: job.location || null,
            isNew: true,
          },
        })
      )
    )

    await db.company.update({
      where: { id: id },
      data: { lastChecked: new Date() },
    })

    return NextResponse.json({
      newJobsCount: createdJobs.length,
      jobs: createdJobs,
    })
  } catch (error) {
    console.error("[COMPANY_CHECK]", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to check for jobs" },
      { status: 500 }
    )
  }
}
