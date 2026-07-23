import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import axios from "axios"
import * as cheerio from "cheerio"

interface ScrapedJob {
  title: string
  url: string
  location?: string
}

async function scrapeCareerPage(url: string): Promise<ScrapedJob[]> {
  const jobs: ScrapedJob[] = []

  try {
    const { data: html } = await axios.get(url, {
      timeout: 15000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    })

    const $ = cheerio.load(html)
    const baseUrl = new URL(url).origin

    if (url.includes("boards.greenhouse.io")) {
      $("div.posting").each((_, el) => {
        const title = $(el).find("a.posting-title").text().trim()
        const href = $(el).find("a.posting-title").attr("href")
        const location = $(el).find("span.location").text().trim()
        if (title && href) {
          jobs.push({
            title,
            url: href.startsWith("http") ? href : baseUrl + href,
            location: location || undefined,
          })
        }
      })
    } else if (url.includes("jobs.lever.co")) {
      $("div.posting").each((_, el) => {
        const title = $(el).find("a.posting-name").text().trim()
        const href = $(el).find("a.posting-name").attr("href")
        const location = $(el).find("span.posting-location").text().trim()
        if (title && href) {
          jobs.push({
            title,
            url: href.startsWith("http") ? href : baseUrl + href,
            location: location || undefined,
          })
        }
      })
    } else {
      $("a").each((_, el) => {
        const text = $(el).text().trim().toLowerCase()
        const href = $(el).attr("href")
        if (
          href &&
          (text.includes("job") ||
            text.includes("career") ||
            text.includes("position") ||
            text.includes("role") ||
            text.includes("opening") ||
            text.includes("vacancy"))
        ) {
          const fullUrl = href.startsWith("http") ? href : baseUrl + href
          if (!jobs.some((j) => j.url === fullUrl)) {
            jobs.push({
              title: $(el).text().trim(),
              url: fullUrl,
            })
          }
        }
      })
    }
  } catch {
    throw new Error(`Failed to scrape career page: ${url}`)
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
