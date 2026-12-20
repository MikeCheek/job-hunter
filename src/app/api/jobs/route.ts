import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { normalizeCurrency, normalizePeriod, parseAmount } from "@/lib/salary"
import type { Prisma } from "@prisma/client"

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const where: Prisma.JobWhereInput = {}

    const company = searchParams.get("company")
    if (company) {
      where.company = { contains: company, mode: "insensitive" }
    }

    const source = searchParams.get("source")
    if (source) {
      where.source = source
    }

    const remote = searchParams.get("remote")
    if (remote !== null) {
      where.remote = remote === "true"
    }

    const jobType = searchParams.get("jobType")
    if (jobType) {
      where.jobType = jobType
    }

    const search = searchParams.get("search")
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { company: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
      ]
    }

    const hidden = searchParams.get("hidden")
    if (hidden === "true" || hidden === "false") {
      where.hidden = hidden === "true"
    }

    // List views never render the long text fields, and they're by far the
    // bulk of the payload (full descriptions, original-language copies).
    // They're omitted unless ?full=true is passed; the job detail page
    // fetches /api/jobs/[id], which always returns everything.
    const full = searchParams.get("full") === "true"
    const select = full
      ? undefined
      : {
          id: true,
          externalId: true,
          title: true,
          company: true,
          location: true,
          salaryMin: true,
          salaryMax: true,
          currency: true,
          salaryPeriod: true,
          jobType: true,
          seniorityLevel: true,
          starred: true,
          remote: true,
          originalLanguage: true,
          source: true,
          sourceUrl: true,
          jobSourceId: true,
          hidden: true,
          postedDate: true,
          scrapedAt: true,
          createdAt: true,
          updatedAt: true,
          analysis: true,
        }

    // Optional pagination: ?limit=50&cursor=<last id from previous page>.
    const limitParam = parseInt(searchParams.get("limit") || "", 10)
    const take = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : undefined
    const cursor = searchParams.get("cursor")

    const page = {
      where,
      orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }],
      ...(take && { take }),
      ...(take && cursor && { cursor: { id: cursor }, skip: 1 }),
    }
    const jobs = select
      ? await db.job.findMany({ ...page, select })
      : await db.job.findMany({ ...page, include: { analysis: true } })

    return NextResponse.json(jobs)
  } catch (error) {
    console.error("Failed to fetch jobs:", error)
    return NextResponse.json({ error: "Failed to fetch jobs" }, { status: 500 })
  }
}

// The form sends its numbers as text.
function salaryColumns(body: Record<string, unknown>) {
  const amount = (value: unknown) => {
    const parsed = typeof value === "number" ? value : typeof value === "string" ? parseAmount(value) : null
    return parsed && parsed > 0 ? Math.round(parsed) : null
  }
  const salaryMin = amount(body.salaryMin)
  const salaryMax = amount(body.salaryMax)
  if (salaryMin === null && salaryMax === null) return {}
  return {
    salaryMin,
    salaryMax,
    currency: normalizeCurrency(typeof body.currency === "string" ? body.currency : null),
    salaryPeriod: normalizePeriod(body.salaryPeriod),
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    if (!body.title || !body.company) {
      return NextResponse.json({ error: "Title and company are required" }, { status: 400 })
    }

    const data = {
      title: body.title,
      company: body.company,
      location: body.location,
      description: body.description || "",
      requirements: body.requirements || [],
      responsibilities: body.responsibilities || [],
      ...salaryColumns(body),
      jobType: body.jobType,
      seniorityLevel: body.seniorityLevel,
      remote: body.remote,
      source: body.source || "manual",
      sourceUrl: body.url || body.sourceUrl,
      postedDate: body.postedDate ? new Date(body.postedDate) : null,
    }

    const job = body.externalId
      ? await db.job.upsert({
          where: { externalId: body.externalId },
          create: { ...data, externalId: body.externalId },
          update: data,
        })
      : await db.job.create({ data })

    return NextResponse.json(job)
  } catch (error) {
    console.error("Failed to create job:", error)
    return NextResponse.json({ error: "Failed to create job" }, { status: 500 })
  }
}
